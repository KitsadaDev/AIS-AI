import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import handler, { createApp } from '../src/app.js';
import { createMemoryRepo, isUuid } from '../src/lib/repo.js';
import { createWebhookClient } from '../src/lib/webhook.js';
import {
  analyzeThaiTranscript,
  createBotnoiClient,
  parseBotnoiTranscript,
  signBotnoiWebhookV2,
  verifyBotnoiWebhookV2,
} from '../src/lib/botnoi.js';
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

test('Botnoi: แปลง transcript, ตรวจลายเซ็น Webhook V2, โทรออกและซิงก์ log/audio ครบวงจร', async () => {
  const parsed = parseBotnoiTranscript(
    '2026-12-17 15:00:01 Bot: สวัสดีค่ะ ขอเรียนสายคุณกิตติพงษ์ค่ะ\n2026-12-17 15:00:04 User: ครับ กิตติพงษ์พูดครับ\n',
  );
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], { role: 'bot', text: 'สวัสดีค่ะ ขอเรียนสายคุณกิตติพงษ์ค่ะ' });
  assert.deepEqual(parsed[1], { role: 'customer', text: 'ครับ กิตติพงษ์พูดครับ' });

  const ts = String(Math.floor(Date.now() / 1000));
  const raw = JSON.stringify({ id: 'evt_123', type: 'conversation.closed', data: { conversation_id: 'oc_abc' } });
  const sig = signBotnoiWebhookV2(ts, 'deliv_01', raw, 'whsec_test');
  assert.equal(
    verifyBotnoiWebhookV2({ timestamp: ts, deliveryId: 'deliv_01', signature: sig, rawBody: raw, secret: 'whsec_test' }),
    true,
  );
  assert.equal(
    verifyBotnoiWebhookV2({ timestamp: ts, deliveryId: 'deliv_01', signature: 'sha256=bad', rawBody: raw, secret: 'whsec_test' }),
    false,
  );

  // Mock Botnoi upstream server responses matching OpenAPI paths (including required trailing slashes)
  const calledUrls = [];
  const fakeFetch = async (url, init) => {
    calledUrls.push(`${init?.method || 'GET'} ${url}`);
    const u = new URL(url);
    if (u.pathname === '/me') {
      return new Response(JSON.stringify({ _id: 'tenant_01', username: 'innohome_dev', verified: true }), { status: 200 });
    }
    if (u.pathname === '/agent/create_update_agent' && init.method === 'PUT') {
      return new Response(JSON.stringify({ status_code: 200, bot_info: { agent_id: 'agt_inno_01' } }), { status: 200 });
    }
    if (u.pathname === '/v1/provisioning/tenants/tenant_01/calls' && init.method === 'POST') {
      return new Response(JSON.stringify({ call_id: 'oc_0123456789abcdef0123456789abcdef', status: 'queued' }), { status: 202 });
    }
    if (u.pathname === '/v1/provisioning/tenants/tenant_01/calls/oc_0123456789abcdef0123456789abcdef') {
      return new Response(
        JSON.stringify({
          call_id: 'oc_0123456789abcdef0123456789abcdef',
          status: 'completed',
          path: 'pstn',
          destination: '+66812345678',
          ended_by: 'remote_party',
          completed_at: '2026-12-17T08:30:00Z',
        }),
        { status: 200 },
      );
    }
    if (u.pathname === '/logs/list_file/') {
      return new Response(JSON.stringify(['agt_inno_01/2026-12-17_15-30-00_0812345678.txt']), { status: 200 });
    }
    if (u.pathname === '/logs/read_log/') {
      return new Response(
        JSON.stringify({
          key: 'agt_inno_01/2026-12-17_15-30-00_0812345678.txt',
          text: '2026-12-17 15:30:01 Bot: สวัสดีค่ะ\n2026-12-17 15:30:03 User: รับทราบครับ\n',
        }),
        { status: 200 },
      );
    }
    return new Response(JSON.stringify({ detail: 'not found' }), { status: 404 });
  };

  const repo = createMemoryRepo();
  const borrower = await repo.upsertBorrower({
    contract_no: 'IH-BN-01',
    name: 'คุณกิตติพงษ์',
    phone: '+66812345678',
    loan_type: 'ขายฝาก',
    amount_due: 28500,
    due_date: isoDayOffset(3),
    payment_status: 'unpaid',
  });
  const botnoi = createBotnoiClient({ apiKey: 'bn_test_key', fetchImpl: fakeFetch });
  const webhookDelivered = [];
  const app = createApp({
    config: {
      port: 0,
      frontendOrigins: ['http://localhost:3000'],
      botnoiWebhookSecret: 'whsec_test',
      companyWebhookUrl: 'https://innohome.test/webhook',
      publicBackendUrl: 'https://api.innohome.test',
      dataResidencyRegion: 'Thailand (Bangkok)',
    },
    repo,
    botnoi,
    webhook: {
      send: async (_url, _sec, payload) => {
        webhookDelivered.push(payload);
        return { ok: true, status: 200 };
      },
    },
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Sync Agent -> saves agent_id agt_inno_01
    const syncAg = await fetch(`${base}/api/botnoi/agents/sync`, { method: 'POST' });
    assert.equal(syncAg.status, 200);
    const syncAgBody = await syncAg.json();
    assert.equal(syncAgBody.settings.agentId, 'agt_inno_01');

    // 2. Place outbound call via Botnoi
    const placeRes = await fetch(`${base}/api/botnoi/calls`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ borrower_id: borrower.id }),
    });
    assert.equal(placeRes.status, 201);
    const placed = await placeRes.json();
    assert.equal(placed.call.external_call_id, 'oc_0123456789abcdef0123456789abcdef');

    // 3. Sync call status -> pulls transcript + sets WAV audio proxy + forwards to company webhook
    const syncCallRes = await fetch(`${base}/api/botnoi/calls/${placed.call.id}/sync`, { method: 'POST' });
    assert.equal(syncCallRes.status, 200);
    const synced = await syncCallRes.json();
    assert.equal(synced.call.stage, 'sent');
    assert.equal(synced.call.transcript.length, 2);
    assert.match(synced.call.recording_url, /\/api\/botnoi\/audio\?file_path=/);
    assert.equal(webhookDelivered.length, 1);

    // Verify trailing slashes on /logs/list_file/ and /logs/read_log/
    assert.ok(calledUrls.some((u) => u.includes('/logs/list_file/?')));
    assert.ok(calledUrls.some((u) => u.includes('/logs/read_log/?')));

    // 4. Botnoi Webhook V2 verification + dedupe
    const whPayload = JSON.stringify({
      id: 'evt_dedupe_01',
      type: 'conversation.agent_message',
      data: {
        conversation_id: 'oc_0123456789abcdef0123456789abcdef',
        message: { role: 'assistant', text: 'ขอบคุณค่ะ' },
      },
    });
    const whTs = String(Math.floor(Date.now() / 1000));
    const whSig = signBotnoiWebhookV2(whTs, 'deliv_99', whPayload, 'whsec_test');

    const badSigRes = await fetch(`${base}/api/botnoi/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Id': 'deliv_99',
        'X-Webhook-Timestamp': whTs,
        'X-Webhook-Event': 'conversation.agent_message',
        'X-Webhook-Signature-V2': 'sha256=invalid',
      },
      body: whPayload,
    });
    assert.equal(badSigRes.status, 401);

    const goodWh = await fetch(`${base}/api/botnoi/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Id': 'deliv_99',
        'X-Webhook-Timestamp': whTs,
        'X-Webhook-Event': 'conversation.agent_message',
        'X-Webhook-Signature-V2': whSig,
      },
      body: whPayload,
    });
    assert.equal(goodWh.status, 200);
    const goodWhJson = await goodWh.json();
    assert.equal(goodWhJson.matched, true);

    // Retry same event id -> deduped
    const dupWh = await fetch(`${base}/api/botnoi/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Id': 'deliv_99',
        'X-Webhook-Timestamp': whTs,
        'X-Webhook-Event': 'conversation.agent_message',
        'X-Webhook-Signature-V2': whSig,
      },
      body: whPayload,
    });
    const dupJson = await dupWh.json();
    assert.equal(dupJson.duplicate, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Vercel rewrite ?__vercel_path= คืนค่า req.url และ query params ให้ Express ถูกต้อง', async () => {
  const server = http.createServer((req, res) => handler(req, res));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${base}/src/app.js?__vercel_path=health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);

    const rootRes = await fetch(`${base}/src/app.js?__vercel_path=`);
    assert.equal(rootRes.status, 200);
    const rootJson = await rootRes.json();
    assert.equal(rootJson.health, '/health');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('สายที่ Botnoi ปฏิเสธก่อนโทรออก (ไม่มี external_call_id) ไม่นับตัดโควตาครั้งที่โทร', async () => {
  const repo = createMemoryRepo();
  const borrower = await repo.upsertBorrower({
    contract_no: 'IH-FAIL-PRE',
    name: 'คุณทดสอบ',
    phone: '+66812345678',
    loan_type: 'ขายฝาก',
    amount_due: 30000,
    due_date: isoDayOffset(3),
    payment_status: 'unpaid',
  });

  // จำลองประวัติสายที่เคยพังก่อนส่งถึง Botnoi (stage=failed, external_call_id=null) 2 รอบ
  await repo.createCall({
    borrower_id: borrower.id,
    contract_no: borrower.contract_no,
    borrower_name: borrower.name,
    target_phone: borrower.phone,
    attempt: 1,
    max_attempts: 2,
    stage: 'failed',
    external_call_id: null,
  });
  await repo.createCall({
    borrower_id: borrower.id,
    contract_no: borrower.contract_no,
    borrower_name: borrower.name,
    target_phone: borrower.phone,
    attempt: 2,
    max_attempts: 2,
    stage: 'failed',
    external_call_id: null,
  });

  const botnoi = {
    defaultAgentId: 'agt_test',
    outboundPath: 'pbx',
    placeOutboundCall: async () => ({ call_id: 'oc_retry_ok_00000000000000000000', status: 'queued' }),
  };

  const app = createApp({ config: { port: 0, frontendOrigins: [] }, repo, botnoi });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/botnoi/calls`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ borrower_id: borrower.id }),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.call.attempt, 1);
    assert.equal(body.call.external_call_id, 'oc_retry_ok_00000000000000000000');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('analyzeThaiTranscript แยกเคสไม่ใช่เจ้าตัว (PDPA) และสรุปเจตนาการชำระภาษาไทยถูกต้อง', () => {
  const wrong = analyzeThaiTranscript(
    [
      { role: 'bot', text: 'ขอเรียนสายคุณกฤษฎา ถูกต้องไหมคะ' },
      { role: 'customer', text: 'ไม่ใช่ครับ ผมเป็นน้องชาย พี่เขาไม่อยู่ครับ' },
      { role: 'bot', text: 'ต้องขออภัยค่ะ เพื่อความปลอดภัยของข้อมูลส่วนบุคคล ขอวางสายก่อนนะคะ' },
    ],
    { borrowerName: 'คุณกฤษฎา', contractNo: 'IH-TEST-001', loanType: 'ขายฝาก', amountDue: 30000 },
  );
  assert.equal(wrong.identityVerified, false);
  assert.equal(wrong.callStatus, 'wrong_person');
  assert.match(wrong.paymentIntent, /ไม่ใช่เจ้าตัว/);

  const postpone = analyzeThaiTranscript(
    [
      { role: 'bot', text: 'ขอเรียนสายคุณกฤษฎา ถูกต้องไหมคะ' },
      { role: 'customer', text: 'ใช่ครับ ผมเอง' },
      { role: 'customer', text: 'พอดีเงินเข้าช้า ขอเลื่อนไปอีก 2 วันนะครับ' },
    ],
    { borrowerName: 'คุณกฤษฎา', contractNo: 'IH-TEST-001', loanType: 'ขายฝาก', amountDue: 30000 },
  );
  assert.equal(postpone.identityVerified, true);
  assert.equal(postpone.paymentIntent, 'ขอเลื่อนชำระ');
  assert.match(postpone.summary, /30,000 บาท/);

  const paid = analyzeThaiTranscript(
    [
      { role: 'customer', text: 'ใช่ครับ ผมโอนแล้วเมื่อเช้า ส่งสลิปแล้วครับ' },
    ],
    { borrowerName: 'คุณกฤษฎา', contractNo: 'IH-TEST-001', loanType: 'ขายฝาก', amountDue: 30000 },
  );
  assert.equal(paid.paymentIntent, 'แจ้งชำระแล้ว (รอตรวจสอบยอด)');

  const onTime = analyzeThaiTranscript(
    [
      { role: 'customer', text: 'ครับ สะดวกโอนให้พรุ่งนี้เช้าครับ' },
    ],
    { borrowerName: 'คุณกฤษฎา', contractNo: 'IH-TEST-001', loanType: 'ขายฝาก', amountDue: 30000 },
  );
  assert.equal(onTime.paymentIntent, 'ยืนยันชำระตรงเวลา');
});
