import crypto from 'node:crypto';

export function buildWebhookPayload(call, prefs = {}) {
  return {
    event: 'voicebot.call.completed',
    provider: 'AIS_AI_VOICE_BOT',
    tenant: 'INNOVESTOR_INNOHOME',
    data_residency: 'Thailand (Bangkok)',
    call: {
      id: call.id,
      contract_no: call.contract_no,
      borrower_name: call.borrower_name,
      target_phone: call.target_phone,
      caller_id: call.caller_id,
      loan_type: call.loan_type,
      amount_due: call.amount_due,
      due_date: call.due_date,
      attempt: call.attempt,
      max_attempts: call.max_attempts,
      call_status: call.call_status,
      identity_verified: call.identity_verified,
      payment_intent: call.payment_intent || null,
      summary: call.summary || null,
      ...(prefs.includeTranscript !== false ? { transcript: call.transcript || [] } : {}),
      ...(prefs.includeAudioUrl !== false ? { recording_url: call.recording_url || null } : {}),
      started_at: call.started_at,
      ended_at: call.ended_at,
      pdpa_expires_at: call.pdpa_expires_at || null,
    },
  };
}

export function signWebhookPayload(rawBody, secret) {
  if (!secret) return '';
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function createWebhookClient({ defaultUrl = '', defaultSecret = '', fetchImpl = fetch } = {}) {
  return {
    configured: Boolean(defaultUrl),

    async send(targetUrl, secret, payload) {
      const url = targetUrl || defaultUrl;
      const signingKey = secret || defaultSecret;

      if (!url) {
        return { ok: false, error: 'ยังไม่ได้ตั้งค่า Webhook URL ของระบบบริษัท InnoHome' };
      }

      const raw = JSON.stringify(payload);
      const headers = {
        'Content-Type': 'application/json',
        'X-AIS-VoiceBot-Tenant': 'InnoHome',
      };
      if (signingKey) {
        headers['X-InnoHome-Signature'] = `sha256=${signWebhookPayload(raw, signingKey)}`;
      }

      try {
        const res = await fetchImpl(url, { method: 'POST', headers, body: raw });
        if (!res.ok) {
          return {
            ok: false,
            status: res.status,
            error: `ปลายทาง Webhook ตอบกลับ HTTP ${res.status} กรุณาตรวจสอบปลายทางแล้วกดส่งใหม่`,
          };
        }
        return { ok: true, status: res.status };
      } catch (err) {
        return {
          ok: false,
          error: `ไม่สามารถเชื่อมต่อ Webhook ปลายทางได้ (${err.message || 'network error'})`,
        };
      }
    },
  };
}
