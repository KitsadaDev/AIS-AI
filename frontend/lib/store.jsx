'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BACKEND_URL, supabase, isDemoMode } from './supabase.js';
import {
  DEFAULT_CAMPAIGN,
  DEFAULT_PDPA,
  DEFAULT_WEBHOOK,
  mockBorrowers,
  mockCalls,
} from './mock.js';

const DataContext = createContext(null);
const SETTINGS_KEY = 'innohome-ais-settings-v1';

function readLocalSettings() {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function DataProvider({ children }) {
  const [borrowers, setBorrowers] = useState(isDemoMode ? mockBorrowers : []);
  const [calls, setCalls] = useState(isDemoMode ? mockCalls : []);
  const [campaign, setCampaign] = useState(DEFAULT_CAMPAIGN);
  const [webhook, setWebhook] = useState(DEFAULT_WEBHOOK);
  const [pdpa, setPdpa] = useState(DEFAULT_PDPA);
  const [loading, setLoading] = useState(!isDemoMode);
  const [error, setError] = useState('');

  useEffect(() => {
    const saved = readLocalSettings();
    if (saved.campaign) setCampaign((prev) => ({ ...prev, ...saved.campaign }));
    if (saved.webhook) setWebhook((prev) => ({ ...prev, ...saved.webhook }));
    if (saved.pdpa) setPdpa((prev) => ({ ...prev, ...saved.pdpa }));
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
    if (isDemoMode) return;
    setLoading(true);
    setError('');
    try {
      const [bRes, cRes] = await Promise.all([
        supabase.from('borrowers').select('*').order('due_date', { ascending: true }),
        supabase.from('calls').select('*').order('started_at', { ascending: false }).limit(150),
      ]);
      if (bRes.error) throw new Error(bRes.error.message);
      if (cRes.error) throw new Error(cRes.error.message);
      setBorrowers(bRes.data || []);
      setCalls(cRes.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    if (isDemoMode) return undefined;
    const channel = supabase
      .channel('innohome-calls-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calls' }, () => {
        load();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  const upsertBorrowers = useCallback(
    async (list) => {
      if (isDemoMode) {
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
    [load],
  );

  const deleteBorrower = useCallback(
    async (id) => {
      if (isDemoMode) {
        setBorrowers((prev) => prev.filter((x) => x.id !== id));
        return;
      }
      const { error: e } = await supabase.from('borrowers').delete().eq('id', id);
      if (e) throw new Error(e.message);
      await load();
    },
    [load],
  );

  const retryWebhook = useCallback(async (callId) => {
    if (isDemoMode) {
      setCalls((prev) =>
        prev.map((c) =>
          c.id === callId
            ? { ...c, stage: 'sent', webhook_error: null, webhook_delivered_at: new Date().toISOString() }
            : c,
        ),
      );
      return { ok: true };
    }
    if (!BACKEND_URL) throw new Error('ยังไม่ได้ตั้งค่า NEXT_PUBLIC_BACKEND_URL');
    const { data } = await supabase.auth.getSession();
    const res = await fetch(`${BACKEND_URL}/api/calls/${callId}/push-webhook`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${data.session?.access_token || ''}` },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'ส่ง Webhook ใหม่ไม่สำเร็จ');
    setCalls((prev) => prev.map((c) => (c.id === callId ? { ...c, ...body } : c)));
    return body;
  }, []);

  // จำลองการโทรออกจริงในโหมดเดโม (รองรับทั้ง ยืนยันตัวตนผ่าน, ไม่รับสายรอโทรซ้ำ, และ ไม่ใช่เจ้าตัว PDPA)
  const simulateOutboundCall = useCallback(
    (borrower, scenario = 'answered') => {
      if (!borrower) return null;
      const now = new Date();
      const started = now.toISOString();
      const ended = new Date(now.getTime() + (scenario === 'answered' ? 84000 : 32000)).toISOString();
      const expires = new Date(now.getTime() + (pdpa.audioRetentionDays || 90) * 86400000).toISOString();

      const existingAttempts = calls.filter((c) => c.borrower_id === borrower.id).length;
      const attempt = Math.min(2, existingAttempts + 1);

      let newCall;
      if (scenario === 'wrong_person') {
        newCall = {
          id: `sim-${Date.now()}`,
          borrower_id: borrower.id,
          contract_no: borrower.contract_no,
          borrower_name: borrower.name,
          target_phone: borrower.phone,
          caller_id: campaign.callerId,
          loan_type: borrower.loan_type,
          amount_due: borrower.amount_due,
          due_date: borrower.due_date,
          attempt,
          max_attempts: 1 + Number(campaign.maxRetries ?? 1),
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
          id: `sim-${Date.now()}`,
          borrower_id: borrower.id,
          contract_no: borrower.contract_no,
          borrower_name: borrower.name,
          target_phone: borrower.phone,
          caller_id: campaign.callerId,
          loan_type: borrower.loan_type,
          amount_due: borrower.amount_due,
          due_date: borrower.due_date,
          attempt,
          max_attempts: 1 + Number(campaign.maxRetries ?? 1),
          call_status: attempt < 2 ? 'retry_scheduled' : 'no_answer',
          identity_verified: false,
          stage: attempt < 2 ? 'retry_scheduled' : 'sent',
          started_at: started,
          ended_at: ended,
          payment_intent: attempt < 2 ? 'ไม่รับสาย · ตั้งคิวโทรซ้ำครั้งที่ 2' : 'ไม่รับสาย (ครบ 2 ครั้ง)',
          summary:
            attempt < 2
              ? `ลูกค้าไม่รับสายในการโทรครั้งที่ 1/2 ระบบตั้งคิวโทรซ้ำอัตโนมัติอีก 1 ครั้งภายใน ${campaign.retryIntervalHours} ชั่วโมง`
              : 'ลูกค้าไม่รับสายครบ 2 ครั้งตามเงื่อนไข ระบบส่งสถานะกลับเข้า Webhook บริษัทเพื่อให้เจ้าหน้าที่ติดตามต่อ',
          recording_url: null,
          webhook_error: null,
          webhook_delivered_at: attempt < 2 ? null : ended,
          pdpa_expires_at: expires,
          pdpa_purged: false,
          transcript: [],
        };
      } else {
        newCall = {
          id: `sim-${Date.now()}`,
          borrower_id: borrower.id,
          contract_no: borrower.contract_no,
          borrower_name: borrower.name,
          target_phone: borrower.phone,
          caller_id: campaign.callerId,
          loan_type: borrower.loan_type,
          amount_due: borrower.amount_due,
          due_date: borrower.due_date,
          attempt,
          max_attempts: 1 + Number(campaign.maxRetries ?? 1),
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
      return newCall;
    },
    [calls, campaign, pdpa.audioRetentionDays],
  );

  const saveCampaign = useCallback(
    async (next) => {
      const merged = { ...campaign, ...next };
      setCampaign(merged);
      persistLocal({ campaign: merged });
      return merged;
    },
    [campaign, persistLocal],
  );

  const saveWebhook = useCallback(
    async (next) => {
      const merged = { ...webhook, ...next };
      setWebhook(merged);
      persistLocal({ webhook: merged });
      return merged;
    },
    [webhook, persistLocal],
  );

  const savePdpa = useCallback(
    async (next) => {
      const merged = { ...pdpa, ...next };
      setPdpa(merged);
      persistLocal({ pdpa: merged });
      return merged;
    },
    [pdpa, persistLocal],
  );

  const purgeOldAudioDemo = useCallback(() => {
    let count = 0;
    setCalls((prev) =>
      prev.map((c) => {
        if (!c.pdpa_purged && (c.recording_url || c.transcript?.length)) {
          count += 1;
          return { ...c, recording_url: null, transcript: [], pdpa_purged: true };
        }
        return c;
      }),
    );
    return count;
  }, []);

  const value = useMemo(
    () => ({
      borrowers,
      calls,
      campaign,
      webhook,
      pdpa,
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
      purgeOldAudioDemo,
    }),
    [
      borrowers,
      calls,
      campaign,
      webhook,
      pdpa,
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
