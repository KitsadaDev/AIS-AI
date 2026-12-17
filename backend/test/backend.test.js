import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { createMemoryRepo, isUuid } from '../src/lib/repo.js';
import { createWebhookClient } from '../src/lib/webhook.js';
import {
  bangkokDateString,
  daysUntil,
  listEligibleBorrowers,
  purgeExpiredPdpaData,
  recordVerification,
  saveCallResult,
  triggerOutboundCall,
} from '../src/lib/pipeline.js';

function isoDayOffset(days) {
  return bangkokDateString(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
}

test('คัดกรองเฉพาะผู้กู้ที่ยังไม่ชำระและครบกำหนดภายใน 3 วัน', async () => {
  const repo = createMemoryRepo();
  await repo.upsertBorrower({
    contract_no: 'IH-001',
    name: 'คุณสมชาย ใจดี',
    phone: '+66812345678',
    loan_type: 'ขายฝาก',
    amount_due: 25000,
    due_date: isoDayOffset(3),
    payment_status: 'unpaid',
    is_pilot: true,
  });
  await repo.upsertBorrower({
    contract_no: 'IH-002',
    name: 'คุณมานี ชำระแล้ว',
    phone: '+66822223333',
    loan_type: 'จำนอง',
    amount_due: 15000,
    due_date: isoDayOffset(2),
    payment_status: 'paid',
    is_pilot: true,
  });
  await repo.upsertBorrower({
    contract_no: 'IH-003',
    name: 'คุณวิชัย อีก 10 วัน',
    phone: '+66833334444',
    loan_type: 'ขายฝาก',
    amount_due: 30000,
    due_date: isoDayOffset(10),
    payment_status: 'unpaid',
    is_pilot: false,
  });

  const eligible = await listEligibleBorrowers(repo);
  assert.equal(eligible.length, 1);
  assert.equal(eligible[0].contract_no, 'IH-001');
});

test('ไม่รับสายตั้งคิวโทรซ้ำได้อีก 1 ครั้ง และไม่เกิน 2 ครั้ง', async () => {
  const repo = createMemoryRepo();
  const borrower = await repo.upsertBorrower({
    contract_no: 'IH-010',
    name: 'คุณอรทัย',
    phone: '+66899998888',
    loan_type: 'จำนอง',
    amount_due: 18500,
    due_date: isoDayOffset(3),
    payment_status: 'unpaid',
  });

  const mockWebhook = { send: async () => ({ ok: true, status: 200 }) };
  const call1 = await triggerOutboundCall(repo, { borrowerId: borrower.id, attempt: 1 });
  const afterNoAnswer = await saveCallResult(repo, mockWebhook, {}, call1.id, { call_status: 'no_answer' });
  assert.equal(afterNoAnswer.stage, 'retry_scheduled');
  assert.equal(afterNoAnswer.attempt, 1);

  const call2 = await triggerOutboundCall(repo, { borrowerId: borrower.id, attempt: 2 });
  assert.equal(call2.attempt, 2);

  await assert.rejects(
    () => triggerOutboundCall(repo, { borrowerId: borrower.id, attempt: 3 }),
    /ครบจำนวนครั้งที่อนุญาต/,
  );
});

test('ไม่ใช่เจ้าตัว บอทวางสายทันทีตาม PDPA และไม่เปิดเผยยอด', async () => {
  const repo = createMemoryRepo();
  const borrower = await repo.upsertBorrower({
    contract_no: 'IH-020',
    name: 'คุณกิตติศักดิ์',
    phone: '+66851112222',
    loan_type: 'ขายฝาก',
    amount_due: 42000,
    due_date: isoDayOffset(2),
    payment_status: 'unpaid',
  });

  const call = await triggerOutboundCall(repo, { borrowerId: borrower.id, attempt: 1 });
  const wrongPerson = await recordVerification(repo, call.id, {
    verified: false,
    transcript: [
      { role: 'bot', text: 'ขอเรียนสายคุณกิตติศักดิ์ ถูกต้องไหมคะ' },
      { role: 'customer', text: 'ไม่ใช่ครับ นี่น้องชายครับ' },
      { role: 'bot', text: 'ต้องขออภัยที่รบกวนค่ะ เพื่อความปลอดภัยของข้อมูลส่วนบุคคล ขอวางสายก่อนนะคะ' },
    ],
  });

  assert.equal(wrongPerson.identity_verified, false);
  assert.equal(wrongPerson.stage, 'wrong_person');
  assert.equal(wrongPerson.call_status, 'wrong_person');
});

test('ลบไฟล์เสียงและข้อความสนทนาอัตโนมัติเมื่อครบกำหนด PDPA', async () => {
  const repo = createMemoryRepo();
  const expiredCall = await repo.createCall({
    contract_no: 'IH-OLD-01',
    borrower_name: 'คุณเก่า เก็บครบกำหนด',
    target_phone: '+66810000001',
    caller_id: '+6621148899',
    attempt: 1,
    max_attempts: 2,
    call_status: 'answered',
    stage: 'sent',
    recording_url: 'https://storage.th.example/old.mp3',
    transcript: [{ role: 'bot', text: 'สวัสดีค่ะ' }],
    pdpa_expires_at: '2025-01-01T00:00:00.000Z',
  });

  const result = await purgeExpiredPdpaData(repo);
  assert.equal(result.purgedCount, 1);

  const after = await repo.getCall(expiredCall.id);
  assert.equal(after.pdpa_purged, true);
  assert.equal(after.recording_url, null);
  assert.deepEqual(after.transcript, []);
});

test('ส่ง Webhook เมื่อไม่ใช่เจ้าตัว (wrong_person) และคง stage เดิมพร้อม data_residency', async () => {
  const repo = createMemoryRepo();
  await repo.setSetting('pdpa_settings', { dataResidency: 'Thailand (Bangkok — AIS Cloud)' });
  const borrower = await repo.upsertBorrower({
    contract_no: 'IH-WP-01',
    name: 'คุณวรัญญา',
    phone: '+66845559012',
    loan_type: 'จำนอง',
    amount_due: 32000,
    due_date: isoDayOffset(2),
    payment_status: 'unpaid',
  });
  const call = await triggerOutboundCall(repo, { borrowerId: borrower.id, attempt: 1 });

  const sentPayloads = [];
  const mockWebhook = {
    send: async (_url, _secret, payload) => {
      sentPayloads.push(payload);
      return { ok: true, status: 200 };
    },
  };

  const updated = await recordVerification(
    repo,
    call.id,
    { verified: false, transcript: [{ role: 'customer', text: 'ไม่ใช่ครับ' }] },
    { webhookClient: mockWebhook, config: { companyWebhookUrl: 'https://example.test/wh' } },
  );

  assert.equal(updated.stage, 'wrong_person');
  assert.ok(updated.webhook_delivered_at);
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].data_residency, 'Thailand (Bangkok — AIS Cloud)');
  assert.equal(sentPayloads[0].call.call_status, 'wrong_person');
});

test('รองรับตั้งค่า maxRetries ได้สูงสุด 3 ครั้ง (รวม 4 ครั้ง) และคำนวณวันแบบเวลาไทย UTC+7', async () => {
  const repo = createMemoryRepo();
  await repo.setSetting('campaign_settings', { maxRetries: 3 });
  const borrower = await repo.upsertBorrower({
    contract_no: 'IH-RETRY-03',
    name: 'คุณทดลอง โทรซ้ำ',
    phone: '+66899990001',
    loan_type: 'ขายฝาก',
    amount_due: 10000,
    due_date: isoDayOffset(1),
    payment_status: 'unpaid',
  });

  const call4 = await triggerOutboundCall(repo, { borrowerId: borrower.id, attempt: 4 });
  assert.equal(call4.attempt, 4);
  assert.equal(call4.max_attempts, 4);

  // 2026-12-17T18:30:00Z คือ 2026-12-18 01:30 น. เวลาไทย -> วันครบกำหนด 2026-12-18 ต้องเหลือ 0 วัน
  const bangkokEarlyMorning = new Date('2026-12-17T18:30:00.000Z');
  assert.equal(daysUntil('2026-12-18', bangkokEarlyMorning), 0);
  assert.equal(daysUntil('2026-12-21', bangkokEarlyMorning), 3);
});

test('Webhook timeout และตัวตรวจสอบ UUID ทำงานถูกต้อง', async () => {
  assert.equal(isUuid('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isUuid('not-a-uuid'), false);

  const slowClient = createWebhookClient({
    timeoutMs: 30,
    fetchImpl: (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      }),
  });

  const res = await slowClient.send('https://slow.example/wh', '', { ok: true });
  assert.equal(res.ok, false);
  assert.match(res.error, /ไม่ตอบสนอง/);
});

test('API Validation และล็อกสิทธิ์เมื่อใช้ฐานข้อมูลจริง (non-memory store)', async () => {
  const mem = createMemoryRepo();
  const pgLikeRepo = { ...mem, kind: 'postgres', hasAuthClient: false, getUserFromToken: async () => null };
  const app = createApp({
    config: {
      port: 0,
      isProduction: true,
      allowDevNoAuth: false,
      frontendOrigins: ['http://localhost:3000'],
      voicebotApiKey: 'secret-key-123',
      dataResidencyRegion: 'Thailand (Bangkok)',
    },
    repo: pgLikeRepo,
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const noKey = await fetch(`${base}/api/campaigns/eligible`);
    assert.equal(noKey.status, 401);

    const withKey = await fetch(`${base}/api/campaigns/eligible`, {
      headers: { 'x-api-key': 'secret-key-123' },
    });
    assert.equal(withKey.status, 200);

    const noStaffAuth = await fetch(`${base}/api/borrowers`);
    assert.equal(noStaffAuth.status, 401);

    const badDate = await fetch(`${base}/api/borrowers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': 'secret-key-123' },
      body: JSON.stringify({
        contract_no: 'IH-BAD-01',
        name: 'คุณทดสอบ',
        phone: '0812345678',
        due_date: '2026-02-30',
        amount_due: 1000,
      }),
    });
    assert.equal(badDate.status, 400);

    const negAmount = await fetch(`${base}/api/borrowers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': 'secret-key-123' },
      body: JSON.stringify({
        contract_no: 'IH-BAD-02',
        name: 'คุณทดสอบ',
        phone: '0812345678',
        due_date: '2026-12-20',
        amount_due: -500,
      }),
    });
    assert.equal(negAmount.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
