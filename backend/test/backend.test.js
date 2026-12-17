import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryRepo } from '../src/lib/repo.js';
import {
  listEligibleBorrowers,
  purgeExpiredPdpaData,
  recordVerification,
  saveCallResult,
  triggerOutboundCall,
} from '../src/lib/pipeline.js';

function isoDayOffset(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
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
