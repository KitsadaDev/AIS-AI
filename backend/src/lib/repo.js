import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

const { Pool } = pg;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function hasRealDatabaseUrl(url) {
  return Boolean(url && !url.includes('[YOUR-PASSWORD]'));
}

function toPgPoolConfig(connectionString) {
  const cleanUrl = connectionString.replace(/([?&])pgbouncer=true(&?)/i, (_, p1, p2) => (p2 ? p1 : ''));
  const needsSsl = /supabase\.(com|co)/i.test(cleanUrl) || /sslmode=require/i.test(cleanUrl);
  return {
    connectionString: cleanUrl,
    max: 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    ...(needsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

function formatDateOnly(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function formatIso(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function normalizeBorrowerRow(row) {
  if (!row) return null;
  return {
    ...row,
    amount_due: row.amount_due == null ? 0 : Number(row.amount_due),
    due_date: formatDateOnly(row.due_date),
    created_at: formatIso(row.created_at),
  };
}

function normalizeCallRow(row) {
  if (!row) return null;
  return {
    ...row,
    amount_due: row.amount_due == null ? null : Number(row.amount_due),
    due_date: formatDateOnly(row.due_date),
    started_at: formatIso(row.started_at),
    ended_at: formatIso(row.ended_at),
    webhook_delivered_at: formatIso(row.webhook_delivered_at),
    pdpa_expires_at: formatIso(row.pdpa_expires_at),
    transcript: Array.isArray(row.transcript) ? row.transcript : [],
  };
}

export const DEFAULT_CAMPAIGN_SETTINGS = {
  daysBeforeDue: 3,
  unpaidOnly: true,
  maxRetries: 1,
  retryIntervalHours: 2,
  callerId: '02-114-8899',
  callerIdType: 'company_th',
  pilotMode: true,
  pilotLimit: 10,
  verifyIdentityFirst: true,
  hangupOnWrongPerson: true,
  callWindowWeekday: { start: '09:00', end: '18:00' },
  callWindowWeekend: { enabled: false, start: '10:00', end: '16:00' },
  scripts: {
    greeting: 'สวัสดีค่ะ โทรจากระบบแจ้งเตือนอัตโนมัติ บริษัท อินโนเวสเตอร์ จำกัด หรือ InnoHome ค่ะ ขอเรียนสายคุณ {name} ถูกต้องไหมคะ',
    wrongPersonHangup: 'ต้องขออภัยที่รบกวนค่ะ เพื่อความปลอดภัยของข้อมูลส่วนบุคคล ขอวางสายก่อนนะคะ สวัสดีค่ะ',
    reminderBody: 'ขอแจ้งเตือนกำหนดชำระค่างวดสินเชื่อ{loan_type} เลขที่สัญญา {contract_no} ยอดชำระ {amount} บาท ครบกำหนดวันที่ {due_date} ค่ะ ไม่ทราบว่าสะดวกชำระภายในกำหนดไหมคะ',
    closing: 'รับทราบค่ะ ขอบคุณที่ยืนยันข้อมูลกับ InnoHome นะคะ หากต้องการสอบถามเพิ่มเติมสามารถติดต่อ 090-946-3991 ค่ะ สวัสดีค่ะ',
  },
};

export const DEFAULT_PDPA_SETTINGS = {
  dataResidency: 'Thailand (Bangkok)',
  audioRetentionDays: 90,
  transcriptRetentionDays: 90,
  autoPurgeEnabled: true,
  maskUnverifiedAudio: true,
};

export const DEFAULT_WEBHOOK_SETTINGS = {
  url: '',
  secret: '',
  includeTranscript: true,
  includeAudioUrl: true,
  events: ['answered', 'no_answer', 'wrong_person', 'retry_scheduled'],
};

export const DEFAULT_BOTNOI_SETTINGS = {
  agentId: '',
  tenantId: '',
  outboundPath: 'pstn',
  botName: 'InnoHome Payment Reminder Bot',
};

export function createMemoryRepo() {
  const borrowers = new Map();
  const calls = new Map();
  const settings = new Map([
    ['campaign_settings', DEFAULT_CAMPAIGN_SETTINGS],
    ['pdpa_settings', DEFAULT_PDPA_SETTINGS],
    ['webhook_settings', DEFAULT_WEBHOOK_SETTINGS],
    ['botnoi_settings', DEFAULT_BOTNOI_SETTINGS],
  ]);

  return {
    kind: 'memory',

    async getUserFromToken() {
      return { id: 'local-staff', email: 'chayapha@inno-brand.com', user_metadata: { name: 'คุณชญาภา วิมลเศรษฐ' } };
    },

    async listBorrowers() {
      return [...borrowers.values()].sort((a, b) => a.due_date.localeCompare(b.due_date));
    },

    async getBorrower(id) {
      return borrowers.get(id) || null;
    },

    async upsertBorrower(data) {
      const existing = [...borrowers.values()].find((b) => b.contract_no === data.contract_no) || borrowers.get(data.id);
      const record = {
        id: existing?.id || data.id || crypto.randomUUID(),
        created_at: existing?.created_at || new Date().toISOString(),
        payment_status: 'unpaid',
        is_pilot: false,
        note: '',
        ...existing,
        ...data,
      };
      borrowers.set(record.id, record);
      return record;
    },

    async deleteBorrower(id) {
      borrowers.delete(id);
    },

    async listCalls() {
      return [...calls.values()].sort((a, b) => b.started_at.localeCompare(a.started_at));
    },

    async getCall(id) {
      return calls.get(id) || null;
    },

    async findCallByExternalId(externalCallId) {
      if (!externalCallId) return null;
      return [...calls.values()].find((c) => c.external_call_id === externalCallId) || null;
    },

    async createCall(data) {
      const record = {
        id: data.id || crypto.randomUUID(),
        started_at: data.started_at || new Date().toISOString(),
        ended_at: null,
        transcript: [],
        identity_verified: false,
        pdpa_purged: false,
        external_call_id: null,
        external_log_path: null,
        webhook_error: null,
        webhook_delivered_at: null,
        ...data,
      };
      calls.set(record.id, record);
      return record;
    },

    async updateCall(id, patch) {
      const existing = calls.get(id);
      if (!existing) return null;
      const updated = { ...existing, ...patch };
      calls.set(id, updated);
      return updated;
    },

    async getSetting(key) {
      return settings.has(key) ? settings.get(key) : null;
    },

    async setSetting(key, value) {
      settings.set(key, value);
      return value;
    },
  };
}

export function createSupabaseRepo(url, serviceKey) {
  const client = createClient(url, serviceKey, { auth: { persistSession: false } });

  return {
    kind: 'supabase',

    async getUserFromToken(token) {
      if (!token) return null;
      const { data, error } = await client.auth.getUser(token);
      if (error || !data?.user) return null;
      return data.user;
    },

    async listBorrowers() {
      const { data, error } = await client.from('borrowers').select('*').order('due_date', { ascending: true });
      if (error) throw new Error(error.message);
      return data || [];
    },

    async getBorrower(id) {
      const { data, error } = await client.from('borrowers').select('*').eq('id', id).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },

    async upsertBorrower(record) {
      const { data, error } = await client
        .from('borrowers')
        .upsert(record, { onConflict: 'contract_no' })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },

    async deleteBorrower(id) {
      const { error } = await client.from('borrowers').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },

    async listCalls() {
      const { data, error } = await client.from('calls').select('*').order('started_at', { ascending: false }).limit(200);
      if (error) throw new Error(error.message);
      return data || [];
    },

    async getCall(id) {
      const { data, error } = await client.from('calls').select('*').eq('id', id).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },

    async findCallByExternalId(externalCallId) {
      if (!externalCallId) return null;
      const { data, error } = await client.from('calls').select('*').eq('external_call_id', externalCallId).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },

    async createCall(record) {
      const { data, error } = await client.from('calls').insert(record).select().single();
      if (error) throw new Error(error.message);
      return data;
    },

    async updateCall(id, patch) {
      const { data, error } = await client.from('calls').update(patch).eq('id', id).select().maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },

    async getSetting(key) {
      const { data, error } = await client.from('settings').select('value').eq('key', key).maybeSingle();
      if (error) throw new Error(error.message);
      return data?.value ?? null;
    },

    async setSetting(key, value) {
      const { error } = await client
        .from('settings')
        .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
      if (error) throw new Error(error.message);
      return value;
    },
  };
}

const CALL_COLUMNS = new Set([
  'borrower_id',
  'contract_no',
  'borrower_name',
  'target_phone',
  'caller_id',
  'loan_type',
  'amount_due',
  'due_date',
  'attempt',
  'max_attempts',
  'call_status',
  'identity_verified',
  'stage',
  'started_at',
  'ended_at',
  'payment_intent',
  'summary',
  'transcript',
  'recording_url',
  'external_call_id',
  'external_log_path',
  'webhook_error',
  'webhook_delivered_at',
  'pdpa_expires_at',
  'pdpa_purged',
]);

export function createPostgresRepo(
  databaseUrl,
  { supabaseUrl = '', supabaseServiceKey = '', allowDevBypass = false } = {},
) {
  const pool = new Pool(toPgPoolConfig(databaseUrl));
  const authClient =
    supabaseUrl && supabaseServiceKey
      ? createClient(supabaseUrl, supabaseServiceKey, { auth: { persistSession: false } })
      : null;

  return {
    kind: 'postgres',
    hasAuthClient: Boolean(authClient),
    pool,

    async ping() {
      await pool.query('select 1');
      return true;
    },

    async close() {
      await pool.end();
    },

    async getUserFromToken(token) {
      if (authClient) {
        if (!token) return null;
        const { data, error } = await authClient.auth.getUser(token);
        if (error || !data?.user) return null;
        return data.user;
      }
      if (allowDevBypass) {
        return { id: 'local-staff', email: 'chayapha@inno-brand.com', user_metadata: { name: 'คุณชญาภา วิมลเศรษฐ' } };
      }
      return null;
    },

    async listBorrowers() {
      const { rows } = await pool.query('select * from borrowers order by due_date asc');
      return rows.map(normalizeBorrowerRow);
    },

    async getBorrower(id) {
      if (!isUuid(id)) return null;
      const { rows } = await pool.query('select * from borrowers where id = $1 limit 1', [id]);
      return normalizeBorrowerRow(rows[0] || null);
    },

    async upsertBorrower(data) {
      const paymentStatus = data.payment_status === 'paid' ? 'paid' : 'unpaid';
      const { rows } = await pool.query(
        `insert into borrowers (
          contract_no, phone, name, loan_type, property_ref, amount_due, due_date, payment_status, is_pilot, note
        ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        on conflict (contract_no) do update set
          phone = excluded.phone,
          name = excluded.name,
          loan_type = excluded.loan_type,
          property_ref = excluded.property_ref,
          amount_due = excluded.amount_due,
          due_date = excluded.due_date,
          payment_status = excluded.payment_status,
          is_pilot = excluded.is_pilot,
          note = excluded.note
        returning *`,
        [
          data.contract_no,
          data.phone,
          data.name,
          data.loan_type === 'จำนอง' ? 'จำนอง' : 'ขายฝาก',
          data.property_ref ?? null,
          Number(data.amount_due || 0),
          data.due_date,
          paymentStatus,
          Boolean(data.is_pilot),
          data.note ?? '',
        ],
      );
      return normalizeBorrowerRow(rows[0]);
    },

    async deleteBorrower(id) {
      if (!isUuid(id)) return false;
      const { rowCount } = await pool.query('delete from borrowers where id = $1', [id]);
      return rowCount > 0;
    },

    async listCalls() {
      const { rows } = await pool.query('select * from calls order by started_at desc limit 200');
      return rows.map(normalizeCallRow);
    },

    async getCall(id) {
      if (!isUuid(id)) return null;
      const { rows } = await pool.query('select * from calls where id = $1 limit 1', [id]);
      return normalizeCallRow(rows[0] || null);
    },

    async findCallByExternalId(externalCallId) {
      if (!externalCallId) return null;
      const { rows } = await pool.query('select * from calls where external_call_id = $1 limit 1', [externalCallId]);
      return normalizeCallRow(rows[0] || null);
    },

    async createCall(data) {
      const borrowerId = isUuid(data.borrower_id) ? data.borrower_id : null;
      const { rows } = await pool.query(
        `insert into calls (
          borrower_id, contract_no, borrower_name, target_phone, caller_id,
          loan_type, amount_due, due_date, attempt, max_attempts,
          call_status, identity_verified, stage, started_at, ended_at,
          payment_intent, summary, transcript, recording_url,
          external_call_id, external_log_path,
          webhook_error, webhook_delivered_at, pdpa_expires_at, pdpa_purged
        ) values (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15,
          $16, $17, $18::jsonb, $19,
          $20, $21,
          $22, $23, $24, $25
        ) returning *`,
        [
          borrowerId,
          data.contract_no,
          data.borrower_name,
          data.target_phone,
          data.caller_id || '+6621148899',
          data.loan_type ?? null,
          data.amount_due ?? null,
          data.due_date ?? null,
          data.attempt ?? 1,
          data.max_attempts ?? 2,
          data.call_status || 'queued',
          Boolean(data.identity_verified),
          data.stage || 'queued',
          data.started_at || new Date().toISOString(),
          data.ended_at ?? null,
          data.payment_intent ?? null,
          data.summary ?? null,
          JSON.stringify(Array.isArray(data.transcript) ? data.transcript : []),
          data.recording_url ?? null,
          data.external_call_id ?? null,
          data.external_log_path ?? null,
          data.webhook_error ?? null,
          data.webhook_delivered_at ?? null,
          data.pdpa_expires_at ?? null,
          Boolean(data.pdpa_purged),
        ],
      );
      return normalizeCallRow(rows[0]);
    },

    async updateCall(id, patch) {
      if (!isUuid(id)) return null;
      const entries = Object.entries(patch || {}).filter(([k]) => CALL_COLUMNS.has(k));
      if (entries.length === 0) return this.getCall(id);

      const sets = [];
      const values = [];
      for (const [key, val] of entries) {
        values.push(key === 'transcript' ? JSON.stringify(Array.isArray(val) ? val : []) : val);
        const placeholder = `$${values.length}${key === 'transcript' ? '::jsonb' : ''}`;
        sets.push(`${key} = ${placeholder}`);
      }
      values.push(id);

      const { rows } = await pool.query(
        `update calls set ${sets.join(', ')} where id = $${values.length} returning *`,
        values,
      );
      return normalizeCallRow(rows[0] || null);
    },

    async getSetting(key) {
      const { rows } = await pool.query('select value from settings where key = $1 limit 1', [key]);
      return rows[0]?.value ?? null;
    },

    async setSetting(key, value) {
      await pool.query(
        `insert into settings (key, value, updated_at)
         values ($1, $2::jsonb, now())
         on conflict (key) do update set value = excluded.value, updated_at = now()`,
        [key, JSON.stringify(value)],
      );
      return value;
    },
  };
}
