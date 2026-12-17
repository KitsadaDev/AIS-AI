import crypto from 'node:crypto';
import { normalizePhone } from './phone.js';

export const DEFAULT_BOTNOI_BASE_URL = 'https://backend-voicebot-stg.botnoigroup.com';

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;

export function formatBangkokSlashDate(date = new Date()) {
  const iso = new Date(date.getTime() + BANGKOK_OFFSET_MS).toISOString().slice(0, 10);
  return iso.replaceAll('-', '/');
}

/**
 * แปลงไฟล์ log ของ Botnoi (`YYYY-MM-DD HH:MM:SS Bot: ...\nYYYY-MM-DD HH:MM:SS User: ...`)
 * เป็นรูปแบบ transcript array ของระบบ InnoHome
 */
export function parseBotnoiTranscript(rawText) {
  if (!rawText) return [];
  const lines = String(rawText)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items = [];
  for (const line of lines) {
    const match = line.match(/^(?:\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\s+)?(Bot|Assistant|Agent|User|Customer)\s*:\s*(.+)$/i);
    if (match) {
      const speaker = match[1].toLowerCase();
      const role = speaker === 'user' || speaker === 'customer' ? 'customer' : 'bot';
      items.push({ role, text: match[2].trim() });
    } else if (items.length > 0) {
      items[items.length - 1].text += ` ${line}`;
    } else {
      items.push({ role: 'bot', text: line });
    }
  }
  return items;
}

const WRONG_PERSON_CUSTOMER_RE =
  /(ไม่ใช่|ผิดเบอร์|โทรผิด|ไม่อยู่|ไม่ได้อยู่|ฝากเครื่อง|ฝากโทรศัพท์|ไม่รู้จัก|น้องชาย|น้องสาว|พี่ชาย|พี่สาว|ภรรยา|สามี|คุณแม่|คุณพ่อ|ลูกชาย|ลูกสาว)/;
const WRONG_PERSON_BOT_RE = /(ความปลอดภัยของข้อมูลส่วนบุคคล|ขอวางสายก่อนนะคะ)/;
const PAID_ALREADY_RE = /(จ่ายแล้ว|โอนแล้ว|ชำระแล้ว|ส่งสลิปแล้ว|เพิ่งโอน|โอนไปเมื่อ|จ่ายไปเมื่อ|เคลียร์ยอดแล้ว)/;
const POSTPONE_RE = /(ขอเลื่อน|เลื่อนเป็น|เลื่อนไป|เลื่อนออก|จ่ายช้า|โอนช้า|เงินยังไม่เข้า|เงินเข้าช้า|ไม่ทัน|ขอผัด|ผ่อนผัน)/;
const CONFIRM_ON_TIME_RE = /(สะดวก|ได้ครับ|ได้ค่ะ|ตกลง|พรุ่งนี้|โอนให้|ทันครับ|ทันค่ะ|รับทราบ|โอเค|จ่ายทัน|ตามกำหนด)/;

/**
 * วิเคราะห์บทสนทนาภาษาไทยหลังวางสาย เพื่อแยกเคสไม่ใช่เจ้าตัว (PDPA Gate)
 * และสรุปเจตนาการชำระ (payment_intent + summary) โดยอัตโนมัติ
 */
export function analyzeThaiTranscript(
  transcript = [],
  { borrowerName = 'ผู้กู้', contractNo = '', loanType = '', amountDue = null, endedBy = '' } = {},
) {
  const list = Array.isArray(transcript) ? transcript : [];
  const customerTurns = list.filter((t) => t?.role === 'customer' && t.text).map((t) => t.text.trim());
  const botTurns = list.filter((t) => t?.role === 'bot' && t.text).map((t) => t.text.trim());
  const allCustomerText = customerTurns.join(' ');
  const allBotText = botTurns.join(' ');
  const firstCustomerReply = customerTurns[0] || '';

  const amountLabel =
    amountDue !== null && amountDue !== undefined && Number.isFinite(Number(amountDue))
      ? ` ยอด ${Number(amountDue).toLocaleString('th-TH')} บาท`
      : '';
  const loanLabel = loanType ? `สินเชื่อ${loanType}` : 'สินเชื่อ';
  const contractLabel = contractNo ? ` เลขที่ ${contractNo}` : '';

  // 1. ด่าน PDPA: ผู้รับสายไม่ใช่เจ้าของสัญญา
  if (
    WRONG_PERSON_BOT_RE.test(allBotText) ||
    (firstCustomerReply && WRONG_PERSON_CUSTOMER_RE.test(firstCustomerReply) && !/ใช่(ครับ|ค่ะ|จ้ะ)/.test(firstCustomerReply))
  ) {
    return {
      identityVerified: false,
      callStatus: 'wrong_person',
      paymentIntent: 'ไม่ใช่เจ้าตัว (วางสายตาม PDPA)',
      summary: `ผู้รับสายแจ้งว่าไม่ใช่${borrowerName} บอทจึงยุติการสนทนาอย่างสุภาพทันทีโดยไม่เปิดเผยยอดชำระและข้อมูลสัญญาตามนโยบาย PDPA`,
    };
  }

  // 2. ลูกค้าแจ้งว่าโอนหรือชำระเงินแล้ว
  if (PAID_ALREADY_RE.test(allCustomerText)) {
    return {
      identityVerified: true,
      callStatus: 'answered',
      paymentIntent: 'แจ้งชำระแล้ว (รอตรวจสอบยอด)',
      summary: `${borrowerName} ยืนยันตัวตนผ่าน และแจ้งว่าได้ชำระค่างวด${loanLabel}${contractLabel}${amountLabel} เรียบร้อยแล้ว แนะนำฝ่ายบัญชีตรวจสอบยอดรับโอน`,
    };
  }

  // 3. ลูกค้าขอเลื่อนกำหนดชำระ
  if (POSTPONE_RE.test(allCustomerText)) {
    return {
      identityVerified: true,
      callStatus: 'answered',
      paymentIntent: 'ขอเลื่อนชำระ',
      summary: `${borrowerName} ยืนยันตัวตนผ่าน รับทราบยอด${loanLabel}${contractLabel}${amountLabel} แต่แจ้งขอเลื่อนกำหนดชำระ แนะนำเจ้าหน้าที่ InnoHome ติดต่อกลับเพื่อยืนยันวันนัดชำระ`,
    };
  }

  // 4. ลูกค้ายืนยันสะดวกชำระตามกำหนด
  if (CONFIRM_ON_TIME_RE.test(allCustomerText)) {
    return {
      identityVerified: true,
      callStatus: 'answered',
      paymentIntent: 'ยืนยันชำระตรงเวลา',
      summary: `${borrowerName} ยืนยันตัวตนผ่าน รับทราบกำหนดชำระค่างวด${loanLabel}${contractLabel}${amountLabel} และยืนยันสะดวกชำระภายในกำหนด`,
    };
  }

  // 5. มีบทสนทนาแต่ไม่เข้าคำสำคัญเฉพาะเจาะจง
  if (customerTurns.length > 0) {
    const snippet = customerTurns[customerTurns.length - 1].slice(0, 90);
    return {
      identityVerified: true,
      callStatus: 'answered',
      paymentIntent: 'รับสายแล้ว (รอเจ้าหน้าที่ตรวจสอบ)',
      summary: `${borrowerName} รับสายและสนทนากับบอท (${list.length} ประโยค) คำตอบล่าสุด: "${snippet}"`,
    };
  }

  return {
    identityVerified: false,
    callStatus: 'answered',
    paymentIntent: 'รับสาย (ไม่มีเสียงตอบกลับ)',
    summary: `ปลายทางรับสายผ่าน Botnoi (วางสายโดย: ${endedBy || 'remote_party'}) แต่ไม่พบข้อความเสียงตอบกลับจากผู้รับสาย`,
  };
}

/**
 * ตรวจสอบลายเซ็น Webhook V2 ของ Botnoi:
 * Signed string = `${timestamp}.${deliveryId}.${rawBody}`
 * Header X-Webhook-Signature-V2 = `sha256=<hex HMAC-SHA256>`
 */
export function signBotnoiWebhookV2(timestamp, deliveryId, rawBody, secret) {
  if (!secret) return '';
  const signedString = `${timestamp}.${deliveryId}.${rawBody}`;
  return `sha256=${crypto.createHmac('sha256', secret).update(signedString).digest('hex')}`;
}

export function verifyBotnoiWebhookV2({ timestamp, deliveryId, signature, rawBody, secret, toleranceSec = 300 }) {
  if (!secret || !timestamp || !deliveryId || !signature) return false;
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) return false;
  if (toleranceSec > 0 && Math.abs(Math.floor(Date.now() / 1000) - tsNum) > toleranceSec) {
    return false;
  }
  const expected = signBotnoiWebhookV2(String(timestamp), String(deliveryId), String(rawBody || ''), secret);
  const a = Buffer.from(String(signature));
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * สร้าง payload สำหรับ `PUT /agent/create_update_agent` ของ Botnoi
 * โดยผูกสคริปต์ยืนยันตัวตน PDPA และ Webhook กลับมายัง Backend ของ InnoHome
 */
export function buildInnoHomeAgentPayload({
  agentId = '',
  botName = 'InnoHome Payment Reminder Bot',
  campaign = {},
  webhookUrl = '',
  webhookApiKey = '',
  transferPhone = '+66909463991',
} = {}) {
  const scripts = campaign.scripts || {};
  const systemInstruction = [
    'คุณคือผู้ช่วยโทรศัพท์อัตโนมัติภาษาไทยของบริษัท อินโนเวสเตอร์ จำกัด (InnoHome) พูดจาสุภาพ น้ำเสียงเป็นมิตร กระชับ ลงท้ายด้วย "ค่ะ / นะคะ"',
    'หน้าที่: โทรแจ้งเตือนกำหนดชำระค่างวดสินเชื่อขายฝากและจำนองอสังหาริมทรัพย์',
    '',
    'ข้อมูลผู้กู้ประจำสาย (อ่านค่าจากตัวแปรท้ายคำสั่งที่ระบบแนบให้ เช่น name, contract_no, loan_type, amount, due_date, callerNumber — ห้ามเดาตัวเลขเองหากไม่มีค่า):',
    '- ชื่อผู้กู้: ใช้ค่า name (หรือ borrower_name)',
    '- ประเภทสินเชื่อ: ใช้ค่า loan_type (ขายฝาก หรือ จำนอง)',
    '- เลขที่สัญญา: ใช้ค่า contract_no',
    '- ยอดชำระ: ใช้ค่า amount (หรือ amount_due) หน่วยเป็นบาท',
    '- วันครบกำหนดชำระ: ใช้ค่า due_date',
    '',
    'กฎ PDPA ที่ต้องปฏิบัติอย่างเคร่งครัด:',
    '1. ทักทายและยืนยันตัวตนก่อนเสมอ โดยใช้ชื่อผู้กู้จากค่า name:',
    `   - แนวทางทักทาย: "${scripts.greeting || 'สวัสดีค่ะ โทรจากระบบแจ้งเตือนอัตโนมัติ บริษัท อินโนเวสเตอร์ จำกัด หรือ InnoHome ค่ะ ขอเรียนสายคุณ {name} ถูกต้องไหมคะ'}"`,
    '   - ห้ามเปิดเผยยอดชำระ เลขที่สัญญา หรือข้อมูลสินเชื่อใดๆ จนกว่าผู้รับสายจะยืนยันว่าเป็นเจ้าตัว',
    '2. กรณีไม่ใช่เจ้าตัว หรือผู้รับสายปฏิเสธ:',
    `   - พูดว่า: "${scripts.wrongPersonHangup || 'ต้องขออภัยที่รบกวนค่ะ เพื่อความปลอดภัยของข้อมูลส่วนบุคคล ขอวางสายก่อนนะคะ สวัสดีค่ะ'}"`,
    '   - เรียกเครื่องมือ end_call เพื่อวางสายทันทีโดยไม่แจ้งยอดชำระเด็ดขาด',
    '3. กรณียืนยันตัวตนผ่านแล้ว:',
    `   - แจ้งรายละเอียดตามแนวทาง: "${scripts.reminderBody || 'ขอแจ้งเตือนกำหนดชำระค่างวดสินเชื่อ{loan_type} เลขที่สัญญา {contract_no} ยอดชำระ {amount} บาท ครบกำหนดวันที่ {due_date} ค่ะ ไม่ทราบว่าสะดวกชำระภายในกำหนดไหมคะ'}" (แทนค่าจากข้อมูลผู้กู้ประจำสายให้อ่านเป็นภาษาไทยที่เป็นธรรมชาติ)`,
    '   - สรุปทวนความสะดวกในการชำระของลูกค้าสั้นๆ',
    `4. ปิดท้ายอย่างสุภาพ: "${scripts.closing || 'รับทราบค่ะ ขอบคุณที่ยืนยันข้อมูลกับ InnoHome นะคะ หากต้องการสอบถามเพิ่มเติมสามารถติดต่อ 090-946-3991 ค่ะ สวัสดีค่ะ'}" แล้วเรียก end_call`,
  ].join('\n');

  const payload = {
    ...(agentId ? { agent_id: agentId } : {}),
    bot_name: botName,
    agent_data: {
      select_agent: 'gemini_live',
      engine_type: 'voice2voice',
      llm_provider: 'gemini',
      model: 'gemini-3.1-flash-live-preview',
      gemini_live_model: 'models/gemini-3.1-flash-live-preview',
      gemini_voice_name: 'Leda',
      gemini_language_code: 'th-TH',
      greeting_text: scripts.greeting || '',
      system_instruction: systemInstruction,
      tools: [],
      system_tools: {
        handoff: { handoff_agents: [] },
        endcall: {
          enabled: true,
          name: 'end_call',
          description:
            'End the voice call immediately when the callee is not the borrower (PDPA protection) or when the reminder conversation is complete.',
        },
      },
    },
    voice_data: {
      asrProvider: 'elevenlabs',
      languageCode: 'tha',
      ttsProvider: 'botnoivoice',
      languageCode_tts: 'th',
      speakerCode: '60',
      p_control: 1,
      speed: 1,
      formatCode: 'ULAW_8000',
      interruptible: true,
      asr_vad_rules: {
        false_silence_sec: 0.1,
        true_silence_sec: 0.25,
        false_timeout_sec: 1,
      },
    },
    transfer: {
      phonenumber: normalizePhone(transferPhone) || '+66909463991',
    },
    ...(webhookUrl
      ? {
          webhook: {
            enabled: true,
            url: webhookUrl,
            headers: {},
            timeout_seconds: 8,
            auth: webhookApiKey
              ? {
                  type: 'api_key',
                  header_name: 'X-API-Key',
                  api_key: webhookApiKey,
                }
              : { type: 'none' },
          },
        }
      : {}),
  };

  return payload;
}

export function createBotnoiClient({
  apiKey = '',
  baseUrl = DEFAULT_BOTNOI_BASE_URL,
  tenantId = '',
  defaultAgentId = '',
  outboundPath = 'pstn',
  fetchImpl = fetch,
  timeoutMs = 15_000,
} = {}) {
  const cleanBase = (baseUrl || DEFAULT_BOTNOI_BASE_URL).replace(/\/$/, '');
  let cachedTenantId = tenantId || '';

  async function request(path, { method = 'GET', query, body, rawResponse = false } = {}) {
    if (!apiKey) {
      const err = new Error('ยังไม่ได้ตั้งค่า BOTNOI_API_KEY ใน Backend');
      err.status = 503;
      throw err;
    }

    const qs = query
      ? '?' +
        new URLSearchParams(
          Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== ''),
        ).toString()
      : '';
    const url = `${cleanBase}${path}${qs === '?' ? '' : qs}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetchImpl(url, {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal: controller.signal,
      });

      if (rawResponse) {
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          const err = new Error(`Botnoi API error (HTTP ${res.status}): ${text || res.statusText}`);
          err.status = res.status >= 500 ? 502 : res.status;
          throw err;
        }
        return res;
      }

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const msg = data?.message || data?.detail || res.statusText || `HTTP ${res.status}`;
        const err = new Error(`Botnoi API error (${res.status}): ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
        err.status = res.status >= 500 ? 502 : res.status;
        err.code = data?.code;
        throw err;
      }
      return data;
    } catch (err) {
      if (err?.name === 'AbortError' || err?.name === 'TimeoutError') {
        const tErr = new Error(`Botnoi API ไม่ตอบสนองภายใน ${Math.round(timeoutMs / 1000)} วินาที`);
        tErr.status = 504;
        throw tErr;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    configured: Boolean(apiKey),
    baseUrl: cleanBase,
    defaultAgentId,
    outboundPath: outboundPath === 'pbx' ? 'pbx' : 'pstn',

    async getMe() {
      const me = await request('/me');
      if (me?._id) cachedTenantId = me._id;
      return me;
    },

    async resolveTenantId(overrideTenantId = '') {
      if (overrideTenantId) return overrideTenantId;
      if (cachedTenantId) return cachedTenantId;
      const me = await this.getMe();
      if (!me?._id) {
        const err = new Error('ไม่พบ tenant_id (_id) จาก Botnoi /me');
        err.status = 502;
        throw err;
      }
      return me._id;
    },

    async listAgents() {
      return request('/agents');
    },

    async getAgent(agentId) {
      return request(`/agents/${encodeURIComponent(agentId)}`);
    },

    async upsertAgent(payload) {
      return request('/agent/create_update_agent', { method: 'PUT', body: payload });
    },

    async getTrunkStatus(overrideTenantId = '') {
      const tid = await this.resolveTenantId(overrideTenantId);
      return request(`/v1/provisioning/tenants/${encodeURIComponent(tid)}/trunk/status`);
    },

    async placeOutboundCall({ destination, agentId, path, metadata = {}, tenantId: overrideTenantId = '' }) {
      const tid = await this.resolveTenantId(overrideTenantId);
      const chosenAgent = agentId || defaultAgentId;
      if (!chosenAgent) {
        const err = new Error('กรุณาระบุ agent_id หรือตั้งค่า BOTNOI_AGENT_ID ก่อนโทรออกผ่าน Botnoi');
        err.status = 400;
        throw err;
      }
      const chosenPath = path === 'pbx' || path === 'pstn' ? path : this.outboundPath;
      const formattedDest = chosenPath === 'pstn' ? normalizePhone(destination) || destination : destination;

      return request(`/v1/provisioning/tenants/${encodeURIComponent(tid)}/calls`, {
        method: 'POST',
        body: {
          destination: formattedDest,
          agent_id: chosenAgent,
          path: chosenPath,
          metadata,
        },
      });
    },

    async getOutboundCallStatus(callId, overrideTenantId = '') {
      const tid = await this.resolveTenantId(overrideTenantId);
      return request(
        `/v1/provisioning/tenants/${encodeURIComponent(tid)}/calls/${encodeURIComponent(callId)}`,
      );
    },

    // Trailing slash is REQUIRED by Botnoi API (without it, server replies 307)
    async listLogFiles({ agentId, startDate, endDate }) {
      return request('/logs/list_file/', {
        query: {
          agent_id: agentId || defaultAgentId,
          start_date: startDate || formatBangkokSlashDate(),
          end_date: endDate || formatBangkokSlashDate(),
        },
      });
    },

    // Trailing slash is REQUIRED by Botnoi API
    async readLogFile(filePath) {
      return request('/logs/read_log/', {
        query: { file_path: filePath },
      });
    },

    // Returns raw Response streaming audio/wav binary
    async fetchAudioResponse(filePath) {
      return request('/logs/audio_url', {
        query: { file_path: filePath },
        rawResponse: true,
      });
    },

    async createPreviewCallToken({ agentId, channel = 'web' } = {}) {
      const chosenAgent = agentId || defaultAgentId;
      if (!chosenAgent) {
        const err = new Error('กรุณาระบุ agent_id หรือตั้งค่า BOTNOI_AGENT_ID');
        err.status = 400;
        throw err;
      }
      return request('/call/tokens', {
        method: 'POST',
        body: { agent_id: chosenAgent, channel },
      });
    },
  };
}
