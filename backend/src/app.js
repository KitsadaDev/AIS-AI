import crypto from 'node:crypto';
import express from 'express';
import { loadConfig } from './lib/config.js';
import { createMemoryRepo, createPostgresRepo, createSupabaseRepo, hasRealDatabaseUrl } from './lib/repo.js';
import { createWebhookClient, buildWebhookPayload } from './lib/webhook.js';
import {
  bangkokDateString,
  getCampaignSettings,
  getPdpaSettings,
  getWebhookSettings,
  httpError,
  isValidIsoDate,
  listEligibleBorrowers,
  purgeExpiredPdpaData,
  pushCallToWebhook,
  recordVerification,
  saveCallResult,
  triggerOutboundCall,
} from './lib/pipeline.js';
import { normalizePhone } from './lib/phone.js';

function safeKeyEqual(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createApp({ config = loadConfig(), repo, webhook } = {}) {
  repo ??= config.supabaseUrl && config.supabaseServiceKey
    ? createSupabaseRepo(config.supabaseUrl, config.supabaseServiceKey)
    : hasRealDatabaseUrl(config.databaseUrl)
      ? createPostgresRepo(config.databaseUrl, {
          supabaseUrl: config.supabaseUrl,
          supabaseServiceKey: config.supabaseServiceKey,
          allowDevBypass: config.allowDevNoAuth,
        })
      : createMemoryRepo();

  webhook ??= createWebhookClient({
    defaultUrl: config.companyWebhookUrl,
    defaultSecret: config.companyWebhookSecret,
  });

  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && config.frontendOrigins.includes(origin)) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Vary', 'Origin');
      res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, x-api-key');
      res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  const requireVoicebot = (req, _res, next) => {
    if (!config.voicebotApiKey && (repo.kind === 'memory' || config.allowDevNoAuth)) return next();
    if (!config.voicebotApiKey) {
      throw httpError(503, 'ระบบยังไม่ได้ตั้งค่า VOICEBOT_API_KEY');
    }
    if (!safeKeyEqual(req.get('x-api-key'), config.voicebotApiKey)) {
      throw httpError(401, 'x-api-key ไม่ถูกต้อง');
    }
    next();
  };

  const requireStaff = async (req, _res, next) => {
    if (repo.kind === 'memory' || config.allowDevNoAuth) {
      req.user = await repo.getUserFromToken('');
      return next();
    }
    const token = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const apiKey = req.get('x-api-key') || '';
    if (!repo.hasAuthClient && repo.kind === 'postgres') {
      if (config.voicebotApiKey && (safeKeyEqual(apiKey, config.voicebotApiKey) || safeKeyEqual(token, config.voicebotApiKey))) {
        req.user = { id: 'api-staff', email: 'api@inno-brand.com', user_metadata: { name: 'InnoHome API Staff' } };
        return next();
      }
      throw httpError(401, 'กรุณาล็อกอิน (หรือตั้งค่า SUPABASE_SERVICE_ROLE_KEY ใน Backend)');
    }
    const user = token ? await repo.getUserFromToken(token) : null;
    if (!user) throw httpError(401, 'กรุณาล็อกอิน');
    req.user = user;
    next();
  };

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'innohome-ais-voicebot-backend',
      store: repo.kind,
      dataResidency: config.dataResidencyRegion,
    });
  });

  // ---------- API สำหรับ AIS AI Voice Bot ----------
  app.get('/api/campaigns/eligible', requireVoicebot, async (req, res) => {
    const pilotOnly = req.query.pilot === 'true';
    const borrowers = await listEligibleBorrowers(repo, { pilotOnly });
    res.json({ count: borrowers.length, borrowers });
  });

  app.post('/api/calls/outbound', requireVoicebot, async (req, res) => {
    const call = await triggerOutboundCall(repo, {
      borrowerId: req.body?.borrower_id,
      attempt: Number(req.body?.attempt || 1),
    });
    res.status(201).json(call);
  });

  app.patch('/api/calls/:id/verification', requireVoicebot, async (req, res) => {
    const updated = await recordVerification(
      repo,
      req.params.id,
      {
        verified: Boolean(req.body?.verified),
        transcript: Array.isArray(req.body?.transcript) ? req.body.transcript : [],
      },
      { webhookClient: webhook, config },
    );
    res.json(updated);
  });

  app.patch('/api/calls/:id/result', requireVoicebot, async (req, res) => {
    const updated = await saveCallResult(repo, webhook, config, req.params.id, req.body);
    res.json(updated);
  });

  // ---------- API สำหรับ Console หน้าเว็บ (พนักงาน InnoHome) ----------
  app.get('/api/borrowers', requireStaff, async (_req, res) => {
    res.json(await repo.listBorrowers());
  });

  app.post('/api/borrowers', requireStaff, async (req, res) => {
    const b = req.body || {};
    const phone = normalizePhone(b.phone);
    const amountDue = Number(b.amount_due ?? 0);
    if (!b.contract_no || !b.name || !phone || !b.due_date) {
      throw httpError(400, 'กรุณากรอกเลขที่สัญญา ชื่อผู้กู้ เบอร์มือถือไทย และวันครบกำหนดชำระให้ครบ');
    }
    if (!isValidIsoDate(String(b.due_date))) {
      throw httpError(400, 'รูปแบบวันครบกำหนดชำระต้องเป็น YYYY-MM-DD');
    }
    if (!Number.isFinite(amountDue) || amountDue < 0) {
      throw httpError(400, 'ยอดชำระต้องเป็นตัวเลขที่ไม่ติดลบ');
    }
    const saved = await repo.upsertBorrower({
      ...b,
      contract_no: String(b.contract_no).trim(),
      name: String(b.name).trim(),
      phone,
      loan_type: b.loan_type === 'จำนอง' ? 'จำนอง' : 'ขายฝาก',
      payment_status: b.payment_status === 'paid' ? 'paid' : 'unpaid',
      amount_due: amountDue,
    });
    res.status(201).json(saved);
  });

  app.delete('/api/borrowers/:id', requireStaff, async (req, res) => {
    await repo.deleteBorrower(req.params.id);
    res.json({ ok: true });
  });

  app.get('/api/calls', requireStaff, async (_req, res) => {
    res.json(await repo.listCalls());
  });

  app.post('/api/calls/:id/push-webhook', requireStaff, async (req, res) => {
    const updated = await pushCallToWebhook(repo, webhook, config, req.params.id, { force: true });
    res.json(updated);
  });

  // ---------- ตั้งค่าแคมเปญ / Webhook / PDPA ----------
  app.get('/api/settings/campaign', requireStaff, async (_req, res) => {
    res.json(await getCampaignSettings(repo));
  });

  app.put('/api/settings/campaign', requireStaff, async (req, res) => {
    const current = await getCampaignSettings(repo);
    const next = { ...current, ...(req.body || {}) };
    await repo.setSetting('campaign_settings', next);
    res.json(next);
  });

  app.get('/api/settings/webhook', requireStaff, async (_req, res) => {
    res.json(await getWebhookSettings(repo, config));
  });

  app.put('/api/settings/webhook', requireStaff, async (req, res) => {
    const current = await getWebhookSettings(repo, config);
    const next = { ...current, ...(req.body || {}) };
    await repo.setSetting('webhook_settings', next);
    res.json(next);
  });

  app.post('/api/settings/webhook/test', requireStaff, async (_req, res) => {
    const [prefs, pdpa] = await Promise.all([getWebhookSettings(repo, config), getPdpaSettings(repo)]);
    const samplePayload = buildWebhookPayload(
      {
        id: 'test-call-001',
        contract_no: 'IH-2569-TEST',
        borrower_name: 'คุณชญาภา วิมลเศรษฐ (ทดสอบ)',
        target_phone: '+66909463991',
        caller_id: '+6621148899',
        loan_type: 'ขายฝาก',
        amount_due: 18500,
        due_date: bangkokDateString(),
        attempt: 1,
        max_attempts: 2,
        call_status: 'answered',
        identity_verified: true,
        payment_intent: 'ยืนยันชำระตรงเวลา',
        summary: 'ทดสอบการส่งผลการโทรจากระบบ AIS AI Voice Bot เข้าสู่ Webhook ของบริษัท อินโนเวสเตอร์ จำกัด (InnoHome)',
        transcript: [{ role: 'bot', text: 'ทดสอบการเชื่อมต่อ Webhook สำเร็จค่ะ' }],
        recording_url: 'https://storage.th.innohome-voice.example/recordings/test-call-001.mp3',
        started_at: new Date().toISOString(),
        ended_at: new Date().toISOString(),
      },
      { ...prefs, dataResidency: pdpa.dataResidency || config.dataResidencyRegion },
    );
    const result = await webhook.send(prefs.url, prefs.secret, samplePayload);
    if (!result.ok) throw httpError(502, result.error);
    res.json({ ok: true, status: result.status });
  });

  app.get('/api/settings/pdpa', requireStaff, async (_req, res) => {
    res.json(await getPdpaSettings(repo));
  });

  app.put('/api/settings/pdpa', requireStaff, async (req, res) => {
    const current = await getPdpaSettings(repo);
    const next = { ...current, ...(req.body || {}) };
    await repo.setSetting('pdpa_settings', next);
    res.json(next);
  });

  app.post('/api/pdpa/purge', requireStaff, async (_req, res) => {
    res.json(await purgeExpiredPdpaData(repo));
  });

  app.use((req, res) => res.status(404).json({ error: `ไม่พบ ${req.method} ${req.path}` }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const isBadInput = err.type === 'entity.parse.failed' || err.code === '22P02' || err.code === '22007';
    const status = err.status || (isBadInput ? 400 : 500);
    if (status >= 500) console.error(err);
    const msg =
      status >= 500
        ? 'เซิร์ฟเวอร์ขัดข้อง'
        : isBadInput && !err.status
          ? 'รูปแบบข้อมูลที่ส่งมาไม่ถูกต้อง'
          : err.message;
    res.status(status).json({ error: msg });
  });

  return app;
}

let defaultApp;
export default function handler(req, res) {
  defaultApp ??= createApp();
  return defaultApp(req, res);
}
