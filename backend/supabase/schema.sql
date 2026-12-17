-- InnoHome × AIS AI Voice Bot: Schema สำหรับระบบโทรออกแจ้งเตือนก่อนครบกำหนดชำระ
-- แนะนำสร้างโปรเจกต์ Supabase ใน Region ที่รองรับนโยบายจัดเก็บข้อมูลในประเทศไทย / PDPA

create table if not exists borrowers (
  id uuid primary key default gen_random_uuid(),
  contract_no text not null unique,          -- เลขที่สัญญา เช่น IH-2569-0142
  phone text not null,                       -- รูปแบบ +66xxxxxxxxx
  name text not null,                        -- ชื่อ-นามสกุลผู้กู้ (ใช้ให้บอทยืนยันตัวตนก่อนแจ้งยอด)
  loan_type text not null check (loan_type in ('ขายฝาก', 'จำนอง')),
  property_ref text,                         -- ข้อมูลอสังหาริมทรัพย์อ้างอิง (ไม่เปิดเผยในสายหากยังไม่ยืนยันตัวตน)
  amount_due numeric(12, 2) not null default 0,
  due_date date not null,                    -- วันครบกำหนดชำระงวดนี้
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid')),
  is_pilot boolean not null default false,   -- กลุ่มทดลอง 5–10 รายก่อนใช้งานจริง
  note text,
  created_at timestamptz not null default now()
);

create table if not exists calls (
  id uuid primary key default gen_random_uuid(),
  borrower_id uuid references borrowers(id) on delete set null,
  contract_no text not null,
  borrower_name text not null,
  target_phone text not null,
  caller_id text not null default '+6621148899',
  loan_type text,
  amount_due numeric(12, 2),
  due_date date,
  attempt integer not null default 1 check (attempt >= 1 and attempt <= 5),
  max_attempts integer not null default 2 check (max_attempts >= 1 and max_attempts <= 5),
  call_status text not null default 'queued'
    check (call_status in ('queued', 'dialing', 'answered', 'no_answer', 'retry_scheduled', 'wrong_person')),
  identity_verified boolean not null default false,
  stage text not null default 'queued'
    check (stage in ('queued', 'dialing', 'retry_scheduled', 'wrong_person', 'transcribed', 'sent', 'failed')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  payment_intent text,                       -- เช่น ยืนยันชำระตรงเวลา, ขอเลื่อนชำระ, แจ้งชำระแล้ว, ไม่ใช่เจ้าตัว
  summary text,                              -- สรุปผลการสนทนาภาษาไทย
  transcript jsonb not null default '[]'::jsonb,
  recording_url text,
  external_call_id text,                     -- รหัสสายจาก Botnoi (เช่น oc_...)
  external_log_path text,                    -- คีย์ไฟล์ log บน Botnoi สำหรับดึง transcript/WAV
  webhook_error text,
  webhook_delivered_at timestamptz,
  pdpa_expires_at timestamptz,               -- วันที่ระบบจะลบไฟล์เสียงและข้อความอัตโนมัติ
  pdpa_purged boolean not null default false
);

create index if not exists calls_started_at_idx on calls (started_at desc);
create index if not exists calls_stage_idx on calls (stage);
create index if not exists borrowers_due_date_idx on borrowers (due_date asc);

create table if not exists settings (
  key text primary key,
  value jsonb,
  updated_at timestamptz not null default now()
);

alter publication supabase_realtime add table calls;

alter table borrowers enable row level security;
alter table calls enable row level security;
alter table settings enable row level security;

create policy "staff read borrowers" on borrowers for select to authenticated using (true);
create policy "staff write borrowers" on borrowers for all to authenticated using (true) with check (true);
create policy "staff read calls" on calls for select to authenticated using (true);
create policy "staff write calls" on calls for all to authenticated using (true) with check (true);
create policy "staff read settings" on settings for select to authenticated using (true);
create policy "staff write settings" on settings for all to authenticated using (true) with check (true);

-- Migration upgrades for existing databases
alter table calls add column if not exists external_call_id text;
alter table calls add column if not exists external_log_path text;
create index if not exists calls_external_call_id_idx on calls (external_call_id);
alter table calls drop constraint if exists calls_attempt_check;
alter table calls add constraint calls_attempt_check check (attempt >= 1 and attempt <= 5);
alter table calls drop constraint if exists calls_max_attempts_check;
alter table calls add constraint calls_max_attempts_check check (max_attempts >= 1 and max_attempts <= 5);
