'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BACKEND_URL, supabase } from './supabase.js';
import { useAuth } from './auth.jsx';
import {
  DEFAULT_CAMPAIGN,
  DEFAULT_PDPA,
  DEFAULT_WEBHOOK,
  mockBorrowers,
  mockCalls,
} from './mock.js';

const DataContext = createContext(null);
const SETTINGS_KEY = 'innohome-ais-settings-v1';

const DEFAULT_BOTNOI = {
  agentId: '',
  tenantId: '',
  outboundPath: 'pstn',
  botName: 'InnoHome Payment Reminder Bot',
};

function readLocalSettings() {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

async function getAccessToken() {
  if (!supabase) return '';
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || '';
}

async function backendRequest(path, { method = 'GET', body } = {}) {
  if (!BACKEND_URL) throw new Error('ยังไม่ได้ตั้งค่า NEXT_PUBLIC_BACKEND_URL');
  const token = await getAccessToken();
  const headers = {
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const res = await fetch(`${BACKEND_URL}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ (HTTP ${res.status})`);
  return json;
}

export function DataProvider({ children }) {
  const { isDemoSession } = useAuth();
  const [borrowers, setBorrowers] = useState(isDemoSession ? mockBorrowers : []);
  const [calls, setCalls] = useState(isDemoSession ? mockCalls : []);
  const [campaign, setCampaign] = useState(DEFAULT_CAMPAIGN);
  const [webhook, setWebhook] = useState(DEFAULT_WEBHOOK);
  const [pdpa, setPdpa] = useState(DEFAULT_PDPA);
  const [botnoi, setBotnoi] = useState(DEFAULT_BOTNOI);
  const [botnoiStatus, setBotnoiStatus] = useState(null);
  const [loading, setLoading] = useState(!isDemoSession);
  const [error, setError] = useState('');

  useEffect(() => {
    const saved = readLocalSettings();
    if (saved.campaign) setCampaign((prev) => ({ ...prev, ...saved.campaign }));
    if (saved.webhook) setWebhook((prev) => ({ ...prev, ...saved.webhook }));
    if (saved.pdpa) setPdpa((prev) => ({ ...prev, ...saved.pdpa }));
    if (saved.botnoi) setBotnoi((prev) => ({ ...prev, ...saved.botnoi }));
  }, []);

  const persistLocal = useCallback((patch) => {
    const current = readLocalSettings();
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...current, ...patch }));
    } catch {
      /* ignore */
    }
  }, []);

  const load = useCallback(async () => {
    if (isDemoSession) {
      setBorrowers(mockBorrowers);
      setCalls(mockCalls);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [bRes, cRes, sRes] = await Promise.all([
        supabase.from('borrowers').select('*').order('due_date', { ascending: true }),
        supabase.from('calls').select('*').order('started_at', { ascending: false }).limit(150),
        supabase.from('settings').select('key, value'),
      ]);
      if (bRes.error) throw new Error(bRes.error.message);
      if (cRes.error) throw new Error(cRes.error.message);
      setBorrowers(bRes.data || []);
      setCalls(cRes.data || []);

      if (!sRes.error && Array.isArray(sRes.data)) {
        const map = Object.fromEntries(sRes.data.map((row) => [row.key, row.value]));
        if (map.campaign_settings) setCampaign((prev) => ({ ...prev, ...map.campaign_settings }));
        if (map.webhook_settings) setWebhook((prev) => ({ ...prev, ...map.webhook_settings }));
        if (map.pdpa_settings) setPdpa((prev) => ({ ...prev, ...map.pdpa_settings }));
        if (map.botnoi_settings) setBotnoi((prev) => ({ ...prev, ...map.botnoi_settings }));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [isDemoSession]);

  useEffect(() => {
    load();
    if (isDemoSession) return undefined;
    const channel = supabase
      .channel('innohome-calls-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calls' }, () => {
        load();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load, isDemoSession]);

  const upsertBorrowers = useCallback(
    async (list) => {
      if (isDemoSession) {
        setBorrowers((prev) => {
          const map = new Map(prev.map((x) => [x.contract_no, x]));
          for (const item of list) {
            const old = map.get(item.contract_no);
            map.set(item.contract_no, {
              ...(old || { id: crypto.randomUUID(), created_at: new Date().toISOString() }),
              ...item,
            });
          }
          return [...map.values()].sort((a, b) => a.due_date.localeCompare(b.due_date));
        });
        return;
      }
      const { error: e } = await supabase.from('borrowers').upsert(list, { onConflict: 'contract_no' });
      if (e) throw new Error(e.message);
      await load();
    },
    [load, isDemoSession],
  );

  const deleteBorrower = useCallback(
    async (id) => {
      if (isDemoSession) {
        setBorrowers((prev) => prev.filter((x) => x.id !== id));
        return;
      }
      const { error: e } = await supabase.from('borrowers').delete().eq('id', id);
      if (e) throw new Error(e.message);
      await load();
    },
    [load, isDemoSession],
  );

  const retryWebhook = useCallback(async (callId) => {
    if (isDemoSession) {
      setCalls((prev) =>
        prev.map((c) =>
          c.id === callId
            ? { ...c, stage: 'sent', webhook_error: null, webhook_delivered_at: new Date().toISOString() }
            : c,
        ),
      );
      return { ok: true };
    }
    const body = await backendRequest(`/api/calls/${callId}/push-webhook`, { method: 'POST' });
    setCalls((prev) => prev.map((c) => (c.id === callId ? { ...c, ...body } : c)));
    return body;
  }, [isDemoSession]);

  // จำลองการโทรออก (รองรับทั้ง ยืนยันตัวตนผ่าน, ไม่รับสายรอโทรซ้ำ, และ ไม่ใช่เจ้าตัว PDPA)
  const simulateOutboundCall = useCallback(
    (borrower, scenario = 'answered') => {
      if (!borrower) return null;
      const now = new Date();
      const started = now.toISOString();
      const ended = new Date(now.getTime() + (scenario === 'answered' ? 84000 : 32000)).toISOString();
      const expires = new Date(now.getTime() + (pdpa.audioRetentionDays || 90) * 86400000).toISOString();

      const maxAttempts = Math.min(5, Math.max(1, 1 + Number(campaign.maxRetries ?? 1)));
      const existingAttempts = calls.filter((c) => c.borrower_id === borrower.id).length;
      const attempt = Math.min(maxAttempts, existingAttempts + 1);
      const canRetryAgain = attempt < maxAttempts;

      let newCall;
      if (scenario === 'wrong_person') {
        newCall = {
          id: crypto.randomUUID ? crypto.randomUUID() : `sim-${Date.now()}`,
          borrower_id: borrower.id,
          contract_no: borrower.contract_no,
          borrower_name: borrower.name,
          target_phone: borrower.phone,
          caller_id: campaign.callerId,
          loan_type: borrower.loan_type,
          amount_due: borrower.amount_due,
          due_date: borrower.due_date,
          attempt,
          max_attempts: maxAttempts,
          call_status: 'wrong_person',
          identity_verified: false,
          stage: 'wrong_person',
          started_at: started,
          ended_at: ended,
          payment_intent: 'ไม่ใช่เจ้าตัว (วางสายตาม PDPA)',
          summary: `ผู้รับสายไม่ใช่${borrower.name} บอทจึงยุติการสนทนาอย่างสุภาพทันทีโดยไม่เปิดเผยยอดชำระและข้อมูลสัญญาตามนโยบาย PDPA`,
          recording_url: `https://storage.th.ais-voicebot.local/innohome/${borrower.contract_no}-sim.mp3`,
          webhook_error: null,
          webhook_delivered_at: ended,
          pdpa_expires_at: expires,
          pdpa_purged: false,
          transcript: [
            { role: 'bot', text: `สวัสดีค่ะ โทรจากระบบแจ้งเตือนอัตโนมัติ บริษัท อินโนเวสเตอร์ จำกัด หรือ InnoHome ค่ะ ขอเรียนสาย${borrower.name} ถูกต้องไหมคะ` },
            { role: 'customer', text: 'ไม่ใช่ครับ เขาฝากเครื่องไว้ครับ' },
            { role: 'bot', text: campaign.scripts.wrongPersonHangup },
          ],
        };
      } else if (scenario === 'no_answer') {
        newCall = {
          id: crypto.randomUUID ? crypto.randomUUID() : `sim-${Date.now()}`,
          borrower_id: borrower.id,
          contract_no: borrower.contract_no,
          borrower_name: borrower.name,
          target_phone: borrower.phone,
          caller_id: campaign.callerId,
          loan_type: borrower.loan_type,
          amount_due: borrower.amount_due,
          due_date: borrower.due_date,
          attempt,
          max_attempts: maxAttempts,
          call_status: canRetryAgain ? 'retry_scheduled' : 'no_answer',
          identity_verified: false,
          stage: canRetryAgain ? 'retry_scheduled' : 'sent',
          started_at: started,
          ended_at: ended,
          payment_intent: canRetryAgain ? `ไม่รับสาย · ตั้งคิวโทรซ้ำครั้งที่ ${attempt + 1}` : `ไม่รับสาย (ครบ ${maxAttempts} ครั้ง)`,
          summary: canRetryAgain
            ? `ลูกค้าไม่รับสายในการโทรครั้งที่ ${attempt}/${maxAttempts} ระบบตั้งคิวโทรซ้ำอัตโนมัติอีก 1 ครั้งภายใน ${campaign.retryIntervalHours} ชั่วโมง`
            : `ลูกค้าไม่รับสายครบ ${maxAttempts} ครั้งตามเงื่อนไข ระบบส่งสถานะกลับเข้า Webhook บริษัทเพื่อให้เจ้าหน้าที่ติดตามต่อ`,
          recording_url: null,
          webhook_error: null,
          webhook_delivered_at: canRetryAgain ? null : ended,
          pdpa_expires_at: expires,
          pdpa_purged: false,
          transcript: [],
        };
      } else {
        newCall = {
          id: crypto.randomUUID ? crypto.randomUUID() : `sim-${Date.now()}`,
          borrower_id: borrower.id,
          contract_no: borrower.contract_no,
          borrower_name: borrower.name,
          target_phone: borrower.phone,
          caller_id: campaign.callerId,
          loan_type: borrower.loan_type,
          amount_due: borrower.amount_due,
          due_date: borrower.due_date,
          attempt,
          max_attempts: maxAttempts,
          call_status: 'answered',
          identity_verified: true,
          stage: 'sent',
          started_at: started,
          ended_at: ended,
          payment_intent: 'ยืนยันชำระตรงเวลา',
          summary: `${borrower.name} ยืนยันตัวตนถูกต้อง รับทราบกำหนดชำระสินเชื่อ${borrower.loan_type} เลขที่ ${borrower.contract_no} ยอด ${Number(borrower.amount_due).toLocaleString('th-TH')} บาท แจ้งสะดวกโอนชำระก่อนครบกำหนด`,
          recording_url: `https://storage.th.ais-voicebot.local/innohome/${borrower.contract_no}-sim.mp3`,
          webhook_error: null,
          webhook_delivered_at: ended,
          pdpa_expires_at: expires,
          pdpa_purged: false,
          transcript: [
            { role: 'bot', text: `สวัสดีค่ะ โทรจากระบบแจ้งเตือนอัตโนมัติ บริษัท อินโนเวสเตอร์ จำกัด หรือ InnoHome ค่ะ ขอเรียนสาย${borrower.name} ถูกต้องไหมคะ` },
            { role: 'customer', text: 'ใช่ค่ะ พูดสายอยู่ค่ะ' },
            { role: 'bot', text: `ขอบคุณค่ะ ขอแจ้งเตือนกำหนดชำระค่างวดสินเชื่อ${borrower.loan_type} เลขที่สัญญา ${borrower.contract_no} ยอดชำระ ${Number(borrower.amount_due).toLocaleString('th-TH')} บาท ครบกำหนดวันที่ ${borrower.due_date} ค่ะ สะดวกชำระภายในกำหนดไหมคะ` },
            { role: 'customer', text: 'รับทราบค่ะ เดี๋ยวโอนชำระให้ตรงตามกำหนดค่ะ' },
            { role: 'bot', text: campaign.scripts.closing },
          ],
        };
      }

      setCalls((prev) => [newCall, ...prev]);

      if (!isDemoSession && supabase) {
        supabase
          .from('calls')
          .insert(newCall)
          .then(({ error: insertErr }) => {
            if (insertErr) setError(`บันทึกประวัติสายจำลองไม่สำเร็จ: ${insertErr.message}`);
          });
      }

      return newCall;
    },
    [calls, campaign, pdpa.audioRetentionDays, isDemoSession],
  );

  const persistRemoteSetting = useCallback(async (apiPath, dbKey, value) => {
    if (isDemoSession) return;
    if (BACKEND_URL) {
      await backendRequest(apiPath, { method: 'PUT', body: value });
      return;
    }
    const { error: e } = await supabase
      .from('settings')
      .upsert({ key: dbKey, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (e) throw new Error(e.message);
  }, [isDemoSession]);

  const saveCampaign = useCallback(
    async (next) => {
      const merged = { ...campaign, ...next };
      await persistRemoteSetting('/api/settings/campaign', 'campaign_settings', merged);
      setCampaign(merged);
      persistLocal({ campaign: merged });
      return merged;
    },
    [campaign, persistLocal, persistRemoteSetting],
  );

  const saveWebhook = useCallback(
    async (next) => {
      const merged = { ...webhook, ...next };
      await persistRemoteSetting('/api/settings/webhook', 'webhook_settings', merged);
      setWebhook(merged);
      persistLocal({ webhook: merged });
      return merged;
    },
    [webhook, persistLocal, persistRemoteSetting],
  );

  const savePdpa = useCallback(
    async (next) => {
      const merged = { ...pdpa, ...next };
      await persistRemoteSetting('/api/settings/pdpa', 'pdpa_settings', merged);
      setPdpa(merged);
      persistLocal({ pdpa: merged });
      return merged;
    },
    [pdpa, persistLocal, persistRemoteSetting],
  );

  const testWebhook = useCallback(async () => {
    if (isDemoSession) {
      return { ok: true, status: 200, demo: true };
    }
    return backendRequest('/api/settings/webhook/test', { method: 'POST' });
  }, [isDemoSession]);

  const fetchBotnoiStatus = useCallback(async () => {
    if (isDemoSession || !BACKEND_URL) {
      const info = { configured: false, demo: true, baseUrl: 'https://backend-voicebot-stg.botnoigroup.com', settings: botnoi, agents: [], trunk: null };
      setBotnoiStatus(info);
      return info;
    }
    const info = await backendRequest('/api/botnoi/status');
    setBotnoiStatus(info);
    if (info?.settings) {
      setBotnoi((prev) => ({ ...prev, ...info.settings }));
      persistLocal({ botnoi: info.settings });
    }
    return info;
  }, [botnoi, persistLocal, isDemoSession]);

  const saveBotnoi = useCallback(
    async (next) => {
      const merged = { ...botnoi, ...next };
      await persistRemoteSetting('/api/settings/botnoi', 'botnoi_settings', merged);
      setBotnoi(merged);
      persistLocal({ botnoi: merged });
      return merged;
    },
    [botnoi, persistLocal, persistRemoteSetting],
  );

  const syncBotnoiAgent = useCallback(
    async (overrides = {}) => {
      if (isDemoSession) {
        throw new Error('กำลังอยู่ในโหมดเดโม — กรุณาล็อกอินด้วยบัญชีพนักงานจริงเพื่อซิงก์ Agent ไปยัง Botnoi');
      }
      const res = await backendRequest('/api/botnoi/agents/sync', { method: 'POST', body: overrides });
      if (res?.settings) {
        setBotnoi((prev) => ({ ...prev, ...res.settings }));
        persistLocal({ botnoi: res.settings });
      }
      return res;
    },
    [persistLocal, isDemoSession],
  );

  const placeBotnoiCall = useCallback(
    async (borrower, options = {}) => {
      const res = await backendRequest('/api/botnoi/calls', {
        method: 'POST',
        body: {
          borrower_id: borrower.id,
          agent_id: options.agentId || botnoi.agentId || undefined,
          path: options.path || botnoi.outboundPath || 'pstn',
        },
      });
      if (res?.call) {
        setCalls((prev) => [res.call, ...prev.filter((c) => c.id !== res.call.id)]);
      }
      return res;
    },
    [botnoi.agentId, botnoi.outboundPath],
  );

  const syncBotnoiCall = useCallback(async (callId) => {
    const res = await backendRequest(`/api/botnoi/calls/${callId}/sync`, { method: 'POST' });
    if (res?.call) {
      setCalls((prev) => prev.map((c) => (c.id === callId ? { ...c, ...res.call } : c)));
    }
    return res;
  }, []);

  const purgeOldAudioDemo = useCallback(async () => {
    if (!isDemoSession) {
      const res = await backendRequest('/api/pdpa/purge', { method: 'POST' });
      await load();
      return Number(res.purgedCount || 0);
    }
    const targetIds = new Set(
      calls
        .filter((c) => !c.pdpa_purged && (c.recording_url || c.transcript?.length))
        .map((c) => c.id),
    );
    if (targetIds.size > 0) {
      setCalls((prev) =>
        prev.map((c) =>
          targetIds.has(c.id) ? { ...c, recording_url: null, transcript: [], pdpa_purged: true } : c,
        ),
      );
    }
    return targetIds.size;
  }, [calls, load, isDemoSession]);

  const value = useMemo(
    () => ({
      borrowers,
      calls,
      campaign,
      webhook,
      pdpa,
      botnoi,
      botnoiStatus,
      loading,
      error,
      reload: load,
      upsertBorrowers,
      deleteBorrower,
      retryWebhook,
      simulateOutboundCall,
      saveCampaign,
      saveWebhook,
      savePdpa,
      saveBotnoi,
      fetchBotnoiStatus,
      syncBotnoiAgent,
      placeBotnoiCall,
      syncBotnoiCall,
      testWebhook,
      purgeOldAudioDemo,
    }),
    [
      borrowers,
      calls,
      campaign,
      webhook,
      pdpa,
      botnoi,
      botnoiStatus,
      loading,
      error,
      load,
      upsertBorrowers,
      deleteBorrower,
      retryWebhook,
      simulateOutboundCall,
      saveCampaign,
      saveWebhook,
      savePdpa,
      saveBotnoi,
      fetchBotnoiStatus,
      syncBotnoiAgent,
      placeBotnoiCall,
      syncBotnoiCall,
      testWebhook,
      purgeOldAudioDemo,
    ],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
