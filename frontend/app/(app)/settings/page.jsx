'use client';

import { useEffect, useState } from 'react';
import { useData } from '@/lib/store.jsx';
import { BACKEND_URL } from '@/lib/supabase.js';
import { CheckIcon, MicIcon, RefreshIcon, ShieldIcon, WebhookIcon } from '@/components/Icons.jsx';

export default function SettingsPage() {
  const {
    webhook,
    pdpa,
    botnoi,
    botnoiStatus,
    saveWebhook,
    savePdpa,
    saveBotnoi,
    fetchBotnoiStatus,
    syncBotnoiAgent,
    testWebhook,
    purgeOldAudioDemo,
  } = useData();
  const [whForm, setWhForm] = useState(webhook);
  const [pdpaForm, setPdpaForm] = useState(pdpa);
  const [botnoiForm, setBotnoiForm] = useState(botnoi);
  const [notice, setNotice] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [testingWh, setTestingWh] = useState(false);
  const [checkingBotnoi, setCheckingBotnoi] = useState(false);
  const [syncingAgent, setSyncingAgent] = useState(false);

  useEffect(() => {
    setWhForm(webhook);
  }, [webhook]);

  useEffect(() => {
    setPdpaForm(pdpa);
  }, [pdpa]);

  useEffect(() => {
    setBotnoiForm(botnoi);
  }, [botnoi]);

  async function handleCheckBotnoi() {
    setErrMsg('');
    setNotice('');
    setCheckingBotnoi(true);
    try {
      const info = await fetchBotnoiStatus();
      if (info?.configured) {
        setNotice(
          `เชื่อมต่อ Botnoi สำเร็จ · บัญชี ${info.account?.username || info.account?.email || '-'} · พบ ${info.agents?.length || 0} Agent`,
        );
      } else if (info?.demo) {
        setNotice('กำลังใช้งานในโหมดเดโม (ข้อมูลตัวอย่าง) — ล็อกอินด้วยบัญชีพนักงานจริงเพื่อเชื่อมต่อ Botnoi API');
      } else {
        setNotice('Backend ยังไม่ได้ใส่ BOTNOI_API_KEY — กรุณาเพิ่มคีย์จากหน้า Developers ของ Botnoi Voice Console ใน backend/.env หรือ Vercel');
      }
    } catch (err) {
      setErrMsg(err.message || 'ตรวจสอบการเชื่อมต่อ Botnoi ไม่สำเร็จ');
    } finally {
      setCheckingBotnoi(false);
    }
  }

  async function handleSaveBotnoi(e) {
    e.preventDefault();
    setErrMsg('');
    setNotice('');
    try {
      await saveBotnoi(botnoiForm);
      setNotice('บันทึกค่าการเชื่อมต่อ Botnoi Voicebot เรียบร้อยแล้ว');
    } catch (err) {
      setErrMsg(err.message || 'บันทึกการตั้งค่า Botnoi ไม่สำเร็จ');
    }
  }

  async function handleSyncAgent() {
    setErrMsg('');
    setNotice('');
    setSyncingAgent(true);
    try {
      await saveBotnoi(botnoiForm);
      const res = await syncBotnoiAgent({
        agentId: botnoiForm.agentId || undefined,
        botName: botnoiForm.botName || 'InnoHome Payment Reminder Bot',
      });
      setNotice(`ซิงก์ Thai PDPA Voice Agent ไปยัง Botnoi สำเร็จ (Agent ID: ${res?.settings?.agentId || 'สร้างใหม่แล้ว'})`);
    } catch (err) {
      setErrMsg(err.message || 'ซิงก์ Agent ไปยัง Botnoi ไม่สำเร็จ');
    } finally {
      setSyncingAgent(false);
    }
  }

  async function handleSaveWebhook(e) {
    e.preventDefault();
    setErrMsg('');
    setNotice('');
    try {
      await saveWebhook(whForm);
      setNotice('บันทึกการตั้งค่า Webhook ของระบบ InnoHome เรียบร้อยแล้ว');
    } catch (err) {
      setErrMsg(err.message || 'บันทึกการตั้งค่า Webhook ไม่สำเร็จ');
    }
  }

  async function handleTestWebhook() {
    setErrMsg('');
    setNotice('');
    setTestingWh(true);
    try {
      await saveWebhook(whForm);
      const res = await testWebhook();
      setNotice(
        res?.demo
          ? `ส่งข้อมูลทดสอบเข้า ${whForm.url || 'Webhook URL'} สำเร็จ (HTTP 200 OK · โหมดเดโม)`
          : `ส่งข้อมูลทดสอบเข้า ${whForm.url || 'Webhook URL'} สำเร็จ (HTTP ${res?.status || 200})`,
      );
    } catch (err) {
      setErrMsg(err.message || 'ทดสอบส่ง Webhook ไม่สำเร็จ');
    } finally {
      setTestingWh(false);
    }
  }

  async function handleSavePdpa(e) {
    e.preventDefault();
    setErrMsg('');
    setNotice('');
    try {
      await savePdpa(pdpaForm);
      setNotice(`บันทึกนโยบาย PDPA แล้ว · ลบไฟล์เสียงและข้อความอัตโนมัติทุก ${pdpaForm.audioRetentionDays} วัน`);
    } catch (err) {
      setErrMsg(err.message || 'บันทึกนโยบาย PDPA ไม่สำเร็จ');
    }
  }

  async function handlePurgeNow() {
    setErrMsg('');
    setNotice('');
    try {
      const count = await purgeOldAudioDemo();
      setNotice(
        count > 0
          ? `ลบไฟล์เสียงและข้อความสนทนาตามนโยบาย PDPA สำเร็จ ${count} รายการ`
          : 'ไม่มีไฟล์เสียงหรือข้อความค้างลบในระบบ',
      );
    } catch (err) {
      setErrMsg(err.message || 'ลบไฟล์เสียง/ข้อความไม่สำเร็จ');
    }
  }

  const sampleJson = JSON.stringify(
    {
      event: 'voicebot.call.completed',
      provider: 'AIS_AI_VOICE_BOT',
      tenant: 'INNOVESTOR_INNOHOME',
      data_residency: pdpaForm.dataResidency,
      call: {
        contract_no: 'IH-2569-0142',
        borrower_name: 'คุณกิตติพงษ์ รัตนกุล',
        call_status: 'answered',
        identity_verified: true,
        attempt: 1,
        payment_intent: 'ยืนยันชำระตรงเวลา',
        summary: 'ผู้กู้ยืนยันตัวตนผ่าน รับทราบยอดชำระ 28,500 บาท แจ้งโอนพรุ่งนี้เช้า',
        ...(whForm.includeAudioUrl ? { recording_url: 'https://storage.th.ais-voicebot.local/innohome/IH-2569-0142-a1.mp3' } : {}),
        ...(whForm.includeTranscript ? { transcript: [{ role: 'bot', text: 'สวัสดีค่ะ…' }] } : {}),
        pdpa_retention_days: pdpaForm.audioRetentionDays,
      },
    },
    null,
    2,
  );

  return (
    <main className="main">
      <header className="page-header">
        <div className="page-title">
          <span className="eyebrow">Integration & Compliance</span>
          <h1>ตั้งค่า Webhook / API และนโยบาย PDPA</h1>
        </div>
      </header>

      {notice && <div className="alert" role="status">{notice}</div>}
      {errMsg && <div className="alert alert-err" role="alert">{errMsg}</div>}

      <div className="settings-grid">
        {/* Botnoi Agent API Integration */}
        <form className="card settings-card" onSubmit={handleSaveBotnoi} style={{ gridColumn: '1 / -1' }}>
          <div className="settings-head" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <span className="settings-icon"><MicIcon /></span>
              <div>
                <h2>เชื่อมต่อ Botnoi Agent API (Voicebot โทรออกจริง)</h2>
                <p>
                  เชื่อมกับ <code>https://backend-voicebot-stg.botnoigroup.com</code> สำหรับสร้าง Voice Agent ภาษาไทย โทรออกผ่าน SIP/PSTN Trunk และดึง Transcript + ไฟล์เสียง WAV
                </p>
              </div>
            </div>
            <span className={`stage-badge ${botnoiStatus?.configured ? 'ok' : 'neutral'}`}>
              <span className="dot" />
              {botnoiStatus?.configured ? 'เชื่อมต่อ Botnoi แล้ว' : 'รอใส่ BOTNOI_API_KEY ใน Backend'}
            </span>
          </div>

          <div className="row-2">
            <label className="input-group">
              ชื่อ Agent บน Botnoi
              <input
                value={botnoiForm.botName}
                onChange={(e) => setBotnoiForm({ ...botnoiForm, botName: e.target.value })}
                placeholder="InnoHome Payment Reminder Bot"
              />
            </label>
            <label className="input-group">
              Agent ID (เช่น agt_0123456789ab — เว้นว่างเมื่อกดซิงก์เพื่อสร้างใหม่)
              {botnoiStatus?.agents?.length > 0 ? (
                <select
                  value={botnoiForm.agentId}
                  onChange={(e) => setBotnoiForm({ ...botnoiForm, agentId: e.target.value })}
                >
                  <option value="">-- สร้าง Agent ใหม่ --</option>
                  {botnoiStatus.agents.map((ag) => (
                    <option key={ag.agent_id} value={ag.agent_id}>
                      {ag.name} ({ag.agent_id})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={botnoiForm.agentId}
                  onChange={(e) => setBotnoiForm({ ...botnoiForm, agentId: e.target.value })}
                  placeholder="agt_0123456789ab"
                />
              )}
            </label>
          </div>

          <div className="row-2">
            <label className="input-group">
              Setup / Tenant ID (ดึงอัตโนมัติจาก GET /me เมื่อเว้นว่าง)
              <input
                value={botnoiForm.tenantId}
                onChange={(e) => setBotnoiForm({ ...botnoiForm, tenantId: e.target.value })}
                placeholder="6a0000000000000000000001 (อัตโนมัติ)"
              />
            </label>
            <label className="input-group">
              เส้นทางโทรออก (Outbound Path)
              <select
                value={botnoiForm.outboundPath}
                onChange={(e) => setBotnoiForm({ ...botnoiForm, outboundPath: e.target.value })}
              >
                <option value="pstn">PSTN — โทรออกเบอร์มือถือไทย (+66)</option>
                <option value="pbx">PBX — โทรออกผ่านเบอร์ภายในตู้สาขา</option>
              </select>
            </label>
          </div>

          <div className="small muted" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 12, padding: '10px 14px', lineHeight: 1.65 }}>
            <div>
              <strong>Botnoi Webhook Receiver URL (นำไประบุในหน้า Developers ของ Botnoi):</strong>{' '}
              <code>{`${BACKEND_URL || 'https://<backend-domain>.vercel.app'}/api/botnoi/webhook`}</code>
            </div>
            <div>
              รองรับการตรวจลายเซ็น <code>X-Webhook-Signature-V2</code> และดึงไฟล์เสียง <code>GET /logs/audio_url</code> ผ่าน Backend โดยไม่เปิดเผย <code>BOTNOI_API_KEY</code>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button type="submit" className="btn btn-brand btn-sm">
              <CheckIcon /> บันทึกค่า Botnoi
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={handleCheckBotnoi} disabled={checkingBotnoi}>
              <RefreshIcon /> {checkingBotnoi ? 'กำลังตรวจสอบ…' : 'ตรวจสอบการเชื่อมต่อ Botnoi'}
            </button>
            <button type="button" className="btn btn-dark btn-sm" onClick={handleSyncAgent} disabled={syncingAgent}>
              <MicIcon width={15} height={15} /> {syncingAgent ? 'กำลังซิงก์ Agent…' : 'สร้าง/ซิงก์ Thai Agent ไปยัง Botnoi'}
            </button>
          </div>
        </form>

        {/* Webhook / API */}
        <form className="card settings-card" onSubmit={handleSaveWebhook}>
          <div className="settings-head">
            <span className="settings-icon"><WebhookIcon /></span>
            <div>
              <h2>เชื่อมต่อ Webhook / API เข้าระบบบริษัท InnoHome</h2>
              <p>ส่งสถานะรับสาย/ไม่รับ/ไม่ใช่เจ้าตัว สรุปภาษาไทย และลิงก์ไฟล์เสียงแบบ Real-time</p>
            </div>
          </div>

          <label className="input-group">
            Webhook Endpoint URL (HTTPS)
            <input
              type="url"
              value={whForm.url}
              onChange={(e) => setWhForm({ ...whForm, url: e.target.value })}
              placeholder="https://api.inno-brand.com/webhooks/ais-voice-bot"
            />
          </label>

          <label className="input-group">
            Webhook Signing Secret (Header: X-InnoHome-Signature)
            <input
              value={whForm.secret}
              onChange={(e) => setWhForm({ ...whForm, secret: e.target.value })}
              placeholder="whsec_..."
            />
          </label>

          <label className="switch-row">
            <span>แนบข้อความถอดเสียงภาษาไทย (Transcript) ใน Payload</span>
            <span className="switch">
              <input
                type="checkbox"
                checked={whForm.includeTranscript}
                onChange={(e) => setWhForm({ ...whForm, includeTranscript: e.target.checked })}
              />
              <span />
            </span>
          </label>

          <label className="switch-row">
            <span>แนบลิงก์ไฟล์เสียงบันทึกสนทนา (Signed URL) ใน Payload</span>
            <span className="switch">
              <input
                type="checkbox"
                checked={whForm.includeAudioUrl}
                onChange={(e) => setWhForm({ ...whForm, includeAudioUrl: e.target.checked })}
              />
              <span />
            </span>
          </label>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button type="submit" className="btn btn-brand btn-sm">
              <CheckIcon /> บันทึก Webhook
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={handleTestWebhook} disabled={testingWh}>
              {testingWh ? 'กำลังทดสอบส่ง…' : 'ทดสอบส่ง Webhook ทันที'}
            </button>
          </div>

          <div className="block">
            <span className="section-label">ตัวอย่าง JSON Payload ที่ส่งเข้าระบบบริษัท</span>
            <pre className="code-box">{sampleJson}</pre>
          </div>
        </form>

        {/* PDPA & Data Residency */}
        <form className="card settings-card" onSubmit={handleSavePdpa}>
          <div className="settings-head">
            <span className="settings-icon"><ShieldIcon /></span>
            <div>
              <h2>นโยบาย PDPA & การจัดเก็บข้อมูลในประเทศไทย</h2>
              <p>กำหนดระยะเวลาจัดเก็บและลบไฟล์เสียง/ข้อความสนทนาอัตโนมัติ พร้อมแหล่งจัดเก็บข้อมูลในประเทศ</p>
            </div>
          </div>

          <div style={{ background: 'var(--brand-soft)', border: '1px solid #C8E6A3', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <strong style={{ color: 'var(--brand-ink)', fontSize: 14 }}>แหล่งจัดเก็บข้อมูล (Data Residency)</strong>
            <span className="small" style={{ color: 'var(--ink-2)' }}>{pdpaForm.dataResidency}</span>
            <span className="small muted">ไฟล์เสียงและข้อความสนทนาทั้งหมดถูกเข้ารหัสและจัดเก็บภายในประเทศไทยตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA)</span>
          </div>

          <div className="row-2">
            <label className="input-group">
              ระยะเวลาเก็บไฟล์เสียง (วัน)
              <select
                value={pdpaForm.audioRetentionDays}
                onChange={(e) => setPdpaForm({ ...pdpaForm, audioRetentionDays: Number(e.target.value) })}
              >
                <option value={30}>30 วัน</option>
                <option value={60}>60 วัน</option>
                <option value={90}>90 วัน (แนะนำ)</option>
                <option value={180}>180 วัน</option>
              </select>
            </label>
            <label className="input-group">
              ระยะเวลาเก็บข้อความถอดเสียง (วัน)
              <select
                value={pdpaForm.transcriptRetentionDays}
                onChange={(e) => setPdpaForm({ ...pdpaForm, transcriptRetentionDays: Number(e.target.value) })}
              >
                <option value={30}>30 วัน</option>
                <option value={60}>60 วัน</option>
                <option value={90}>90 วัน (แนะนำ)</option>
                <option value={180}>180 วัน</option>
              </select>
            </label>
          </div>

          <label className="switch-row">
            <span>ลบไฟล์เสียงและข้อความสนทนาอัตโนมัติเมื่อครบกำหนด</span>
            <span className="switch">
              <input
                type="checkbox"
                checked={pdpaForm.autoPurgeEnabled}
                onChange={(e) => setPdpaForm({ ...pdpaForm, autoPurgeEnabled: e.target.checked })}
              />
              <span />
            </span>
          </label>

          <label className="switch-row">
            <span>ไม่บันทึกข้อมูลสินเชื่อหากผู้รับสายยืนยันตัวตนไม่ผ่าน</span>
            <span className="switch">
              <input
                type="checkbox"
                checked={pdpaForm.maskUnverifiedAudio}
                onChange={(e) => setPdpaForm({ ...pdpaForm, maskUnverifiedAudio: e.target.checked })}
              />
              <span />
            </span>
          </label>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button type="submit" className="btn btn-brand btn-sm">
              <CheckIcon /> บันทึกนโยบาย PDPA
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={handlePurgeNow}>
              ทดสอบลบไฟล์เสียง/ข้อความทันที
            </button>
          </div>

          <div style={{ borderTop: '1px solid var(--line-soft)', paddingTop: 14, fontSize: 13, color: 'var(--muted)', lineHeight: 1.7 }}>
            <strong style={{ color: 'var(--ink)' }}>ผู้ติดต่อประสานงานโครงการ</strong>
            <div>คุณชญาภา วิมลเศรษฐ · บริษัท อินโนเวสเตอร์ จำกัด (INNOVESTOR CO., LTD.)</div>
            <div>อีเมล: chayapha@inno-brand.com · โทร: 090-946-3991</div>
          </div>
        </form>
      </div>
    </main>
  );
}
