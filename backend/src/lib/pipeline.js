import {
  DEFAULT_BOTNOI_SETTINGS,
  DEFAULT_CAMPAIGN_SETTINGS,
  DEFAULT_PDPA_SETTINGS,
  DEFAULT_WEBHOOK_SETTINGS,
} from './repo.js';
import { normalizePhone } from './phone.js';
import { buildWebhookPayload } from './webhook.js';
import {
  analyzeThaiTranscript,
  buildInnoHomeAgentPayload,
  formatBangkokSlashDate,
  parseBotnoiTranscript,
} from './botnoi.js';

export function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;

export function bangkokDateString(date = new Date()) {
  return new Date(date.getTime() + BANGKOK_OFFSET_MS).toISOString().slice(0, 10);
}

export function isValidIsoDate(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function addDaysIso(iso, days) {
  const d = new Date(iso);
  d.setUTCDate(d.getUTCDate() + Number(days || 90));
  return d.toISOString();
}

export function daysUntil(dueDateStr, now = new Date()) {
  if (!isValidIsoDate(String(dueDateStr || ''))) return NaN;
  const [ty, tm, td] = bangkokDateString(now).split('-').map(Number);
  const [y, m, d] = String(dueDateStr).split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const dueUtc = Date.UTC(y, m - 1, d);
  return Math.round((dueUtc - todayUtc) / (24 * 60 * 60 * 1000));
}

export async function getCampaignSettings(repo) {
  const saved = await repo.getSetting('campaign_settings');
  return { ...DEFAULT_CAMPAIGN_SETTINGS, ...(saved || {}) };
}

export async function getPdpaSettings(repo) {
  const saved = await repo.getSetting('pdpa_settings');
  return { ...DEFAULT_PDPA_SETTINGS, ...(saved || {}) };
}

export async function getWebhookSettings(repo, config) {
  const saved = await repo.getSetting('webhook_settings');
  return {
    ...DEFAULT_WEBHOOK_SETTINGS,
    ...(saved || {}),
    url: saved?.url || config?.companyWebhookUrl || '',
    secret: saved?.secret || config?.companyWebhookSecret || '',
  };
}

export async function getBotnoiSettings(repo, config) {
  const saved = await repo.getSetting('botnoi_settings');
  return {
    ...DEFAULT_BOTNOI_SETTINGS,
    ...(saved || {}),
    agentId: saved?.agentId || config?.botnoiAgentId || '',
    tenantId: saved?.tenantId || config?.botnoiTenantId || '',
    outboundPath: saved?.outboundPath || config?.botnoiOutboundPath || 'pstn',
  };
}

// คัดกรองรายชื่อผู้กู้ที่มีสิทธิ์โทรเตือน: ยังไม่ชำระ + ครบกำหนดภายใน N วัน (ค่าเริ่มต้น 3 วัน)
export async function listEligibleBorrowers(repo, { now = new Date(), pilotOnly = false } = {}) {
  const [borrowers, settings] = await Promise.all([repo.listBorrowers(), getCampaignSettings(repo)]);
  const maxDays = Number(settings.daysBeforeDue ?? 3);

  const eligible = borrowers.filter((b) => {
    if (settings.unpaidOnly && b.payment_status === 'paid') return false;
    if (pilotOnly && !b.is_pilot) return false;
    const diff = daysUntil(b.due_date, now);
    return Number.isFinite(diff) && diff >= 0 && diff <= maxDays;
  });

  if (pilotOnly && settings.pilotLimit > 0) {
    return eligible.slice(0, settings.pilotLimit);
  }
  return eligible;
}

// สร้างคิว/เริ่มสายโทรออก (จำกัดโทรซ้ำสูงสุด 1 ครั้ง รวมเป็น 2 ครั้งต่อรอบบิล)
export async function triggerOutboundCall(repo, { borrowerId, attempt = 1 }) {
  const borrower = await repo.getBorrower(borrowerId);
  if (!borrower) throw httpError(404, 'ไม่พบข้อมูลผู้กู้');
  if (borrower.payment_status === 'paid') throw httpError(400, 'สัญญานี้ชำระเงินแล้ว ระบบข้ามการโทรแจ้งเตือนอัตโนมัติ');

  const [campaign, pdpa] = await Promise.all([getCampaignSettings(repo), getPdpaSettings(repo)]);
  const maxAttempts = Math.min(5, Math.max(1, 1 + Number(campaign.maxRetries ?? 1)));
  if (!Number.isInteger(attempt) || attempt < 1) {
    throw httpError(400, 'จำนวนครั้งที่โทรไม่ถูกต้อง');
  }
  if (attempt > maxAttempts) {
    throw httpError(400, `ครบจำนวนครั้งที่อนุญาตให้โทรซ้ำแล้ว (สูงสุด ${maxAttempts} ครั้ง)`);
  }

  const startedAt = new Date().toISOString();
  const phone = normalizePhone(borrower.phone) || borrower.phone;

  return repo.createCall({
    borrower_id: borrower.id,
    contract_no: borrower.contract_no,
    borrower_name: borrower.name,
    target_phone: phone,
    caller_id: normalizePhone(campaign.callerId) || campaign.callerId,
    loan_type: borrower.loan_type,
    amount_due: borrower.amount_due,
    due_date: borrower.due_date,
    attempt,
    max_attempts: maxAttempts,
    call_status: 'dialing',
    stage: 'dialing',
    started_at: startedAt,
    pdpa_expires_at: addDaysIso(startedAt, pdpa.audioRetentionDays),
  });
}

// บันทึกผลยืนยันตัวตน (PDPA Gate): หากไม่ใช่เจ้าตัว บอทวางสายทันทีโดยไม่แจ้งยอด
export async function recordVerification(repo, callId, { verified, transcript = [] }, { webhookClient, config } = {}) {
  const call = await repo.getCall(callId);
  if (!call) throw httpError(404, 'ไม่พบประวัติสายโทรออก');

  if (!verified) {
    const updated = await repo.updateCall(callId, {
      identity_verified: false,
      call_status: 'wrong_person',
      stage: 'wrong_person',
      payment_intent: 'ไม่ใช่เจ้าตัว (วางสายตาม PDPA)',
      summary: 'ผู้รับสายไม่ใช่เจ้าของสัญญา บอทจึงยุติการสนทนาอย่างสุภาพทันทีโดยไม่เปิดเผยข้อมูลสินเชื่อและยอดชำระตามนโยบาย PDPA',
      transcript,
      ended_at: new Date().toISOString(),
    });
    if (webhookClient) {
      const prefs = await getWebhookSettings(repo, config);
      if (prefs.url) {
        return pushCallToWebhook(repo, webhookClient, config, callId);
      }
    }
    return updated;
  }

  return repo.updateCall(callId, {
    identity_verified: true,
    call_status: 'answered',
    transcript,
  });
}

// ส่งผลลัพธ์สายเข้า Webhook ของบริษัท InnoHome
export async function pushCallToWebhook(repo, webhookClient, config, callId, { force = false } = {}) {
  const call = await repo.getCall(callId);
  if (!call) throw httpError(404, 'ไม่พบประวัติสายโทรออก');

  const [prefs, pdpa] = await Promise.all([getWebhookSettings(repo, config), getPdpaSettings(repo)]);

  if (
    !force &&
    Array.isArray(prefs.events) &&
    prefs.events.length > 0 &&
    call.call_status &&
    !prefs.events.includes(call.call_status)
  ) {
    return call;
  }

  const payload = buildWebhookPayload(call, {
    ...prefs,
    dataResidency: pdpa.dataResidency || config?.dataResidencyRegion || 'Thailand (Bangkok)',
  });
  const result = await webhookClient.send(prefs.url, prefs.secret, payload);

  if (result.ok) {
    const preservedStage =
      call.call_status === 'retry_scheduled'
        ? 'retry_scheduled'
        : call.call_status === 'wrong_person'
          ? 'wrong_person'
          : 'sent';
    return repo.updateCall(callId, {
      stage: preservedStage,
      webhook_error: null,
      webhook_delivered_at: new Date().toISOString(),
    });
  }

  return repo.updateCall(callId, {
    stage: 'failed',
    webhook_error: result.error,
  });
}

// บันทึกผลการโทร (ไม่รับสาย -> ตั้งคิวโทรซ้ำครั้งที่ 2 หรือ ถอดเสียง+สรุป -> ส่ง Webhook)
export async function saveCallResult(repo, webhookClient, config, callId, body = {}) {
  const call = await repo.getCall(callId);
  if (!call) throw httpError(404, 'ไม่พบประวัติสายโทรออก');

  const endedAt = body.ended_at || new Date().toISOString();

  // กรณีไม่รับสายและยังโทรซ้ำได้อีก
  if (body.call_status === 'no_answer' && call.attempt < call.max_attempts) {
    const updated = await repo.updateCall(callId, {
      call_status: 'retry_scheduled',
      stage: 'retry_scheduled',
      payment_intent: `ไม่รับสาย (ตั้งคิวโทรซ้ำครั้งที่ ${call.attempt + 1})`,
      summary: body.summary || `ลูกค้าไม่รับสายในการโทรครั้งที่ ${call.attempt}/${call.max_attempts} ระบบตั้งคิวโทรซ้ำอัตโนมัติอีก 1 ครั้ง`,
      ended_at: endedAt,
    });
    if (webhookClient) {
      const prefs = await getWebhookSettings(repo, config);
      if (prefs.url) {
        return pushCallToWebhook(repo, webhookClient, config, callId);
      }
    }
    return updated;
  }

  const nextStatus = body.call_status || (call.identity_verified ? 'answered' : call.call_status);
  await repo.updateCall(callId, {
    call_status: nextStatus,
    stage: 'transcribed',
    payment_intent: body.payment_intent || call.payment_intent || null,
    summary: body.summary || call.summary || null,
    transcript: Array.isArray(body.transcript) ? body.transcript : call.transcript,
    recording_url: body.recording_url ?? call.recording_url ?? null,
    ended_at: endedAt,
  });

  return pushCallToWebhook(repo, webhookClient, config, callId);
}

// ลบไฟล์เสียงและข้อความสนทนาที่ครบกำหนดระยะเวลาจัดเก็บตาม PDPA
export async function purgeExpiredPdpaData(repo, { now = new Date() } = {}) {
  const calls = await repo.listCalls();
  const nowMs = now.getTime();
  let purgedCount = 0;

  for (const call of calls) {
    if (call.pdpa_purged || !call.pdpa_expires_at) continue;
    if (new Date(call.pdpa_expires_at).getTime() <= nowMs) {
      await repo.updateCall(call.id, {
        recording_url: null,
        transcript: [],
        pdpa_purged: true,
      });
      purgedCount += 1;
    }
  }

  return { purgedCount, checkedAt: now.toISOString() };
}

// ---------- Botnoi Agent API Integration ----------

export async function syncBotnoiInnoHomeAgent(repo, botnoiClient, config, overrides = {}) {
  const [campaign, botnoiPrefs] = await Promise.all([
    getCampaignSettings(repo),
    getBotnoiSettings(repo, config),
  ]);

  const webhookUrl =
    overrides.webhookUrl ||
    (config?.publicBackendUrl ? `${config.publicBackendUrl}/api/botnoi/webhook` : '');
  const webhookApiKey = config?.botnoiWebhookSecret || config?.voicebotApiKey || '';

  const payload = buildInnoHomeAgentPayload({
    agentId: overrides.agentId ?? botnoiPrefs.agentId,
    botName: overrides.botName || botnoiPrefs.botName || 'InnoHome Payment Reminder Bot',
    campaign,
    webhookUrl,
    webhookApiKey,
    transferPhone: overrides.transferPhone || '+66909463991',
  });

  const saved = await botnoiClient.upsertAgent(payload);
  const newAgentId = saved?.bot_info?.agent_id || saved?.agent_id || overrides.agentId || botnoiPrefs.agentId;

  const nextSettings = {
    ...botnoiPrefs,
    ...(newAgentId ? { agentId: newAgentId } : {}),
    botName: payload.bot_name,
  };
  await repo.setSetting('botnoi_settings', nextSettings);

  return { agent: saved, settings: nextSettings };
}

export async function placeBotnoiOutboundCall(
  repo,
  botnoiClient,
  config,
  { borrowerId, attempt, agentId, path } = {},
) {
  const existingCalls = await repo.listCalls();
  const borrowerAttempts = existingCalls.filter(
    (c) => c.borrower_id === borrowerId && (c.external_call_id || c.stage !== 'failed'),
  ).length;
  const resolvedAttempt = Number(attempt || borrowerAttempts + 1);

  const localCall = await triggerOutboundCall(repo, {
    borrowerId,
    attempt: resolvedAttempt,
  });

  const botnoiPrefs = await getBotnoiSettings(repo, config);
  try {
    const queued = await botnoiClient.placeOutboundCall({
      destination: localCall.target_phone,
      agentId: agentId || botnoiPrefs.agentId,
      path: path || botnoiPrefs.outboundPath,
      tenantId: botnoiPrefs.tenantId,
      metadata: {
        local_call_id: localCall.id,
        callerNumber: localCall.target_phone,
        borrower_id: localCall.borrower_id,
        name: localCall.borrower_name,
        borrower_name: localCall.borrower_name,
        contract_no: localCall.contract_no,
        loan_type: localCall.loan_type,
        amount: localCall.amount_due,
        amount_due: localCall.amount_due,
        due_date: localCall.due_date,
        attempt: localCall.attempt,
      },
    });

    const updated = await repo.updateCall(localCall.id, {
      external_call_id: queued.call_id,
      call_status: 'queued',
      stage: 'queued',
    });
    return { call: updated, botnoi: queued };
  } catch (err) {
    await repo.updateCall(localCall.id, {
      stage: 'failed',
      webhook_error: `โทรออกผ่าน Botnoi ไม่สำเร็จ: ${err.message}`,
      ended_at: new Date().toISOString(),
    });
    throw err;
  }
}

export async function syncBotnoiCallStatus(repo, botnoiClient, webhookClient, config, callId) {
  const call = await repo.getCall(callId);
  if (!call) throw httpError(404, 'ไม่พบประวัติสายโทรออก');
  if (!call.external_call_id) {
    throw httpError(400, 'สายนี้ไม่ได้โทรออกผ่าน Botnoi (ไม่มี external_call_id)');
  }

  const botnoiPrefs = await getBotnoiSettings(repo, config);
  const remote = await botnoiClient.getOutboundCallStatus(call.external_call_id, botnoiPrefs.tenantId);

  if (remote.status === 'queued') {
    const updated = await repo.updateCall(call.id, { call_status: 'queued', stage: 'queued' });
    return { call: updated, botnoi: remote };
  }

  if (remote.status === 'dialing' || remote.status === 'ringing') {
    const updated = await repo.updateCall(call.id, { call_status: 'dialing', stage: 'dialing' });
    return { call: updated, botnoi: remote };
  }

  if (remote.status === 'answered') {
    const updated = await repo.updateCall(call.id, {
      call_status: 'answered',
      stage: 'dialing',
    });
    return { call: updated, botnoi: remote };
  }

  if (remote.status === 'failed') {
    const reasonMap = {
      no_answer: 'ไม่มีผู้รับสาย',
      busy: 'สายไม่ว่าง',
      unreachable: 'ติดต่อปลายทางไม่ได้',
      rejected: 'ปลายทางปฏิเสธสาย',
      setup_failed: 'เชื่อมต่อระบบเสียงบอทไม่สำเร็จ',
    };
    const reasonText = reasonMap[remote.reason] || remote.reason || 'โทรไม่สำเร็จ';
    const updated = await saveCallResult(repo, webhookClient, config, call.id, {
      call_status: 'no_answer',
      summary: `Botnoi รายงานผลการโทรครั้งที่ ${call.attempt}/${call.max_attempts}: ${reasonText}`,
      ended_at: remote.completed_at || new Date().toISOString(),
    });
    return { call: updated, botnoi: remote };
  }

  // remote.status === 'completed' -> ดึง log transcript + audio key จาก Botnoi
  let transcript = call.transcript || [];
  let logPath = call.external_log_path || null;
  const agentId = botnoiPrefs.agentId || botnoiClient.defaultAgentId;

  if (agentId && !logPath) {
    try {
      const startDay = formatBangkokSlashDate(new Date(call.started_at || Date.now()));
      const endDay = formatBangkokSlashDate(new Date());
      const files = await botnoiClient.listLogFiles({ agentId, startDate: startDay, endDate: endDay });
      const phoneLocal = String(call.target_phone || '').replace(/^\+66/, '0');
      const matched =
        (Array.isArray(files) &&
          (files.find((f) => f.includes(call.external_call_id)) ||
            files.find((f) => phoneLocal && f.includes(phoneLocal)) ||
            files[0])) ||
        null;

      if (matched) {
        logPath = matched;
        const logRes = await botnoiClient.readLogFile(matched);
        if (logRes?.text) {
          transcript = parseBotnoiTranscript(logRes.text);
        }
      }
    } catch {
      // Log file may still be finalizing on Botnoi; proceed with status sync
    }
  }

  const pdpa = await getPdpaSettings(repo);
  const recordingProxyUrl = logPath
    ? `${config?.publicBackendUrl || ''}/api/botnoi/audio?file_path=${encodeURIComponent(logPath)}`
    : call.recording_url;

  const analysis = analyzeThaiTranscript(transcript, {
    borrowerName: call.borrower_name,
    contractNo: call.contract_no,
    loanType: call.loan_type,
    amountDue: call.amount_due,
    endedBy: remote.ended_by,
  });

  if (analysis.callStatus === 'wrong_person') {
    await repo.updateCall(call.id, {
      external_log_path: logPath,
      recording_url: pdpa.maskUnverifiedAudio ? null : recordingProxyUrl,
      ended_at: remote.completed_at || new Date().toISOString(),
    });
    const updated = await recordVerification(
      repo,
      call.id,
      { verified: false, transcript },
      { webhookClient, config },
    );
    return { call: updated, botnoi: remote };
  }

  await repo.updateCall(call.id, {
    identity_verified: analysis.identityVerified,
    external_log_path: logPath,
  });

  const updated = await saveCallResult(repo, webhookClient, config, call.id, {
    call_status: 'answered',
    payment_intent: call.payment_intent || analysis.paymentIntent,
    summary: call.summary || analysis.summary,
    transcript,
    recording_url: recordingProxyUrl,
    ended_at: remote.completed_at || new Date().toISOString(),
  });

  return { call: updated, botnoi: remote };
}
