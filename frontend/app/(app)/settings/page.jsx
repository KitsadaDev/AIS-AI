'use client';

import { useEffect, useState } from 'react';
import { useData } from '@/lib/store.jsx';
import { BACKEND_URL } from '@/lib/supabase.js';
import { CheckIcon, MicIcon, RefreshIcon, ShieldIcon, TrashIcon, WebhookIcon } from '@/components/Icons.jsx';
import { AlertBanner, Skeleton, Spinner } from '@/components/ui.jsx';
import { FadeIn } from '@/components/MotionUI.jsx';

const TABS = [
  { key: 'botnoi', label: 'Botnoi Voicebot', icon: MicIcon },
  { key: 'webhook', label: 'Webhook / API', icon: WebhookIcon },
  { key: 'pdpa', label: 'นโยบาย PDPA', icon: ShieldIcon },
];

export default function SettingsPage() {
  const {
    webhook,
    pdpa,
    botnoi,
    botnoiStatus,
    loading,
    saveWebhook,
    savePdpa,
    saveBotnoi,
    fetchBotnoiStatus,
    syncBotnoiAgent,
    testWebhook,
    purgeOldAudioDemo,
  } = useData();

  const [activeTab, setActiveTab] = useState('botnoi');
  const [whForm, setWhForm] = useState(webhook);
  const [pdpaForm, setPdpaForm] = useState(pdpa);
  const [botnoiForm, setBotnoiForm] = useState(botnoi);
  const [notice, setNotice] = useState('');
  const [errState, setErrState] = useState(null);

  const [savingBotnoi, setSavingBotnoi] = useState(false);
  const [checkingBotnoi, setCheckingBotnoi] = useState(false);
  const [syncingAgent, setSyncingAgent] = useState(false);

  const [savingWh, setSavingWh] = useState(false);
  const [testingWh, setTestingWh] = useState(false);

  const [savingPdpa, setSavingPdpa] = useState(false);
  const [purging, setPurging] = useState(false);

  useEffect(() => {
    setWhForm(webhook);
  }, [webhook]);

  useEffect(() => {
    setPdpaForm(pdpa);
  }, [pdpa]);

  useEffect(() => {
    setBotnoiForm(botnoi);
  }, [botnoi]);

  function clearFeedback() {
    setErrState(null);
    setNotice('');
  }

  async function handleCheckBotnoi() {
    clearFeedback();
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
        setErrState({
          message: 'Backend ยังไม่ได้ตั้งค่า BOTNOI_API_KEY',
          hint: 'เพิ่มคีย์ BOTNOI_API_KEY จากหน้า Developers ของ Botnoi Voice Console ลงใน backend/.env หรือ Environment Variables บน Vercel แล้วลองตรวจสอบอีกครั้ง',
        });
      }
    } catch (err) {
      setErrState({
        message: err.message || 'ตรวจสอบการเชื่อมต่อ Botnoi ไม่สำเร็จ',
        hint: 'ตรวจสอบว่าเซิร์ฟเวอร์ Backend ทำงานอยู่และตั้งค่า NEXT_PUBLIC_BACKEND_URL ถูกต้อง',
      });
    } finally {
      setCheckingBotnoi(false);
    }
  }

  async function handleSaveBotnoi(e) {
    e.preventDefault();
    clearFeedback();
    setSavingBotnoi(true);
    try {
      await saveBotnoi(botnoiForm);
      setNotice('บันทึกค่าการเชื่อมต่อ Botnoi Voicebot เรียบร้อยแล้ว');
    } catch (err) {
      setErrState({
        message: err.message || 'บันทึกการตั้งค่า Botnoi ไม่สำเร็จ',
        hint: 'ตรวจสอบการเชื่อมต่อแล้วลองบันทึกใหม่อีกครั้ง',
      });
    } finally {
      setSavingBotnoi(false);
    }
  }

  async function handleSyncAgent() {
    clearFeedback();
    setSyncingAgent(true);
    try {
      await saveBotnoi(botnoiForm);
      const res = await syncBotnoiAgent({
        agentId: botnoiForm.agentId || undefined,
        botName: botnoiForm.botName || 'InnoHome Payment Reminder Bot',
      });
      setNotice(`ซิงก์ Thai PDPA Voice Agent ไปยัง Botnoi สำเร็จ (Agent ID: ${res?.settings?.agentId || 'สร้างใหม่แล้ว'})`);
    } catch (err) {
      setErrState({
        message: err.message || 'ซิงก์ Agent ไปยัง Botnoi ไม่สำเร็จ',
        hint: 'ตรวจสอบว่าล็อกอินด้วยบัญชีพนักงานจริง และ Backend ตั้งค่า BOTNOI_API_KEY เรียบร้อยแล้ว',
      });
    } finally {
      setSyncingAgent(false);
    }
  }

  async function handleSaveWebhook(e) {
    e.preventDefault();
    clearFeedback();
    setSavingWh(true);
    try {
      await saveWebhook(whForm);
      setNotice('บันทึกการตั้งค่า Webhook ของระบบ InnoHome เรียบร้อยแล้ว');
    } catch (err) {
      setErrState({
        message: err.message || 'บันทึกการตั้งค่า Webhook ไม่สำเร็จ',
        hint: 'ตรวจสอบรูปแบบ HTTPS URL แล้วลองบันทึกใหม่อีกครั้ง',
      });
    } finally {
      setSavingWh(false);
    }
  }

  async function handleTestWebhook() {
    clearFeedback();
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
      setErrState({
        message: err.message || 'ทดสอบส่ง Webhook ไม่สำเร็จ',
        hint: 'ตรวจสอบว่า Webhook Endpoint URL เปิดรับ POST request ผ่าน HTTPS และคืนสถานะ 2xx',
      });
    } finally {
      setTestingWh(false);
    }
  }

  async function handleSavePdpa(e) {
    e.preventDefault();
    clearFeedback();
    setSavingPdpa(true);
    try {
      await savePdpa(pdpaForm);
      setNotice(`บันทึกนโยบาย PDPA แล้ว · ลบไฟล์เสียงและข้อความอัตโนมัติทุก ${pdpaForm.audioRetentionDays} วัน`);
    } catch (err) {
      setErrState({
        message: err.message || 'บันทึกนโยบาย PDPA ไม่สำเร็จ',
        hint: 'ตรวจสอบการเชื่อมต่อแล้วลองบันทึกใหม่อีกครั้ง',
      });
    } finally {
      setSavingPdpa(false);
    }
  }

  async function handlePurgeNow() {
    clearFeedback();
    setPurging(true);
    try {
      const count = await purgeOldAudioDemo();
      setNotice(
        count > 0
          ? `ลบไฟล์เสียงและข้อความสนทนาตามนโยบาย PDPA สำเร็จ ${count} รายการ`
          : 'ไม่มีไฟล์เสียงหรือข้อความค้างลบในระบบ',
      );
    } catch (err) {
      setErrState({
        message: err.message || 'ลบไฟล์เสียง/ข้อความไม่สำเร็จ',
        hint: 'ตรวจสอบการเชื่อมต่อกับ Backend แล้วลองดำเนินการใหม่อีกครั้ง',
      });
    } finally {
      setPurging(false);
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
    <main id="main-content" className="main">
      <header className="page-header">
        <div className="page-title">
          <span className="eyebrow">Integration & Compliance</span>
          <h1>ตั้งค่า Webhook / API และนโยบาย PDPA</h1>
        </div>
        <div className="pills" role="tablist" aria-label="หมวดการตั้งค่า">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              className={'pill' + (activeTab === key ? ' active' : '')}
              onClick={() => {
                clearFeedback();
                setActiveTab(key);
              }}
            >
              <Icon width={15} height={15} />
              {label}
            </button>
          ))}
        </div>
      </header>

      {notice && <AlertBanner variant="success" message={notice} onDismiss={() => setNotice('')} />}
      {errState && (
        <AlertBanner
          variant="error"
          message={errState.message}
          hint={errState.hint}
          onDismiss={() => setErrState(null)}
        />
      )}

      {loading ? (
        <div className="card settings-card">
          <Skeleton width="45%" height={22} />
          <Skeleton height={44} />
          <Skeleton height={44} />
          <Skeleton height={80} />
        </div>
      ) : (
        <FadeIn contentKey={activeTab}>
          {activeTab === 'botnoi' && (
            <form className="card settings-card" onSubmit={handleSaveBotnoi}>
              <div className="settings-head">
                <div className="settings-head-main">
                  <span className="settings-icon">
                    <MicIcon />
                  </span>
                  <div>
                    <h2>เชื่อมต่อ Botnoi Agent API (Voicebot โทรออกจริง)</h2>
                    <p>
                      เชื่อมกับ <code>https://backend-voicebot-stg.botnoigroup.com</code> สำหรับสร้าง Voice Agent ภาษาไทย โทรออกผ่าน SIP/PSTN Trunk และดึง Transcript + ไฟล์เสียง WAV
                    </p>
                  </div>
                </div>
                <span className={`stage-badge ${botnoiStatus?.configured ? 'ok' : 'neutral'}`}>
                  <span className="dot" aria-hidden="true" />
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
                    disabled={savingBotnoi}
                  />
                </label>
                <label className="input-group">
                  <span>Agent ID</span>
                  {botnoiStatus?.agents?.length > 0 ? (
                    <select
                      value={botnoiForm.agentId}
                      onChange={(e) => setBotnoiForm({ ...botnoiForm, agentId: e.target.value })}
                      disabled={savingBotnoi}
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
                      placeholder="agt_0123456789ab (เว้นว่างเมื่อกดซิงก์เพื่อสร้างใหม่)"
                      disabled={savingBotnoi}
                    />
                  )}
                </label>
              </div>

              <div className="row-2">
                <label className="input-group">
                  Setup / Tenant ID
                  <input
                    value={botnoiForm.tenantId}
                    onChange={(e) => setBotnoiForm({ ...botnoiForm, tenantId: e.target.value })}
                    placeholder="ดึงอัตโนมัติจาก GET /me เมื่อเว้นว่าง"
                    disabled={savingBotnoi}
                  />
                </label>
                <label className="input-group">
                  เส้นทางโทรออก (Outbound Path)
                  <select
                    value={botnoiForm.outboundPath}
                    onChange={(e) => setBotnoiForm({ ...botnoiForm, outboundPath: e.target.value })}
                    disabled={savingBotnoi}
                  >
                    <option value="pstn">PSTN — โทรออกเบอร์มือถือไทย (+66)</option>
                    <option value="pbx">PBX — โทรออกผ่านเบอร์ภายในตู้สาขา</option>
                  </select>
                </label>
              </div>

              <div className="info-panel">
                <div>
                  <strong className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Botnoi Webhook Receiver URL (นำไประบุในหน้า Developers ของ Botnoi):
                  </strong>{' '}
                  <code>{`${BACKEND_URL || 'https://<backend-domain>.vercel.app'}/api/botnoi/webhook`}</code>
                </div>
                <div>
                  รองรับการตรวจลายเซ็น <code>X-Webhook-Signature-V2</code> และดึงไฟล์เสียง{' '}
                  <code>GET /logs/audio_url</code> ผ่าน Backend โดยไม่เปิดเผย <code>BOTNOI_API_KEY</code>
                </div>
              </div>

              <div className="form-actions divider-top">
                <button type="submit" className="btn btn-primary btn-sm" disabled={savingBotnoi}>
                  {savingBotnoi ? <Spinner /> : <CheckIcon />}
                  {savingBotnoi ? 'กำลังบันทึก…' : 'บันทึกค่า Botnoi'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleCheckBotnoi}
                  disabled={checkingBotnoi}
                >
                  {checkingBotnoi ? <Spinner /> : <RefreshIcon />}
                  {checkingBotnoi ? 'กำลังตรวจสอบ…' : 'ตรวจสอบการเชื่อมต่อ'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleSyncAgent}
                  disabled={syncingAgent}
                >
                  {syncingAgent ? <Spinner /> : <MicIcon width={15} height={15} />}
                  {syncingAgent ? 'กำลังซิงก์ Agent…' : 'สร้าง/ซิงก์ Thai Agent'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'webhook' && (
            <div className="settings-grid">
              <form className="card settings-card" onSubmit={handleSaveWebhook}>
                <div className="settings-head">
                  <div className="settings-head-main">
                    <span className="settings-icon">
                      <WebhookIcon />
                    </span>
                    <div>
                      <h2>เชื่อมต่อ Webhook / API เข้าระบบ InnoHome</h2>
                      <p>ส่งสถานะรับสาย/ไม่รับ/ไม่ใช่เจ้าตัว สรุปภาษาไทย และลิงก์ไฟล์เสียงแบบ Real-time</p>
                    </div>
                  </div>
                </div>

                <label className="input-group">
                  Webhook Endpoint URL (HTTPS)
                  <input
                    type="url"
                    value={whForm.url}
                    onChange={(e) => setWhForm({ ...whForm, url: e.target.value })}
                    placeholder="https://api.inno-brand.com/webhooks/ais-voice-bot"
                    disabled={savingWh}
                  />
                </label>

                <label className="input-group">
                  Webhook Signing Secret (Header: X-InnoHome-Signature)
                  <input
                    value={whForm.secret}
                    onChange={(e) => setWhForm({ ...whForm, secret: e.target.value })}
                    placeholder="whsec_..."
                    disabled={savingWh}
                  />
                </label>

                <div className="divider-top">
                  <label className="switch-row">
                    <span>แนบข้อความถอดเสียงภาษาไทย (Transcript) ใน Payload</span>
                    <span className="switch">
                      <input
                        type="checkbox"
                        checked={whForm.includeTranscript}
                        onChange={(e) => setWhForm({ ...whForm, includeTranscript: e.target.checked })}
                        disabled={savingWh}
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
                        disabled={savingWh}
                      />
                      <span />
                    </span>
                  </label>
                </div>

                <div className="form-actions divider-top">
                  <button type="submit" className="btn btn-primary btn-sm" disabled={savingWh}>
                    {savingWh ? <Spinner /> : <CheckIcon />}
                    {savingWh ? 'กำลังบันทึก…' : 'บันทึก Webhook'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleTestWebhook}
                    disabled={testingWh}
                  >
                    {testingWh && <Spinner />}
                    {testingWh ? 'กำลังทดสอบส่ง…' : 'ทดสอบส่ง Webhook ทันที'}
                  </button>
                </div>
              </form>

              <section className="card settings-card" aria-label="ตัวอย่างข้อมูล Webhook">
                <div className="settings-head">
                  <div className="settings-head-main">
                    <div>
                      <h2>ตัวอย่าง JSON Payload</h2>
                      <p>โครงสร้างข้อมูลที่จะส่งไปยังปลายทางของ InnoHome ทันทีหลังจบสาย</p>
                    </div>
                  </div>
                </div>
                <pre className="code-box">{sampleJson}</pre>
              </section>
            </div>
          )}

          {activeTab === 'pdpa' && (
            <form className="card settings-card" onSubmit={handleSavePdpa} style={{ maxWidth: 720 }}>
              <div className="settings-head">
                <div className="settings-head-main">
                  <span className="settings-icon">
                    <ShieldIcon />
                  </span>
                  <div>
                    <h2>นโยบาย PDPA & การจัดเก็บข้อมูลในประเทศไทย</h2>
                    <p>กำหนดระยะเวลาจัดเก็บและลบไฟล์เสียง/ข้อความสนทนาอัตโนมัติ พร้อมแหล่งจัดเก็บข้อมูลในประเทศ</p>
                  </div>
                </div>
              </div>

              <div className="info-panel info-panel-accent">
                <strong className="text-sm font-semibold" style={{ color: 'var(--accent-text)' }}>
                  แหล่งจัดเก็บข้อมูล (Data Residency)
                </strong>
                <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  {pdpaForm.dataResidency}
                </span>
                <span className="text-xs text-muted">
                  ไฟล์เสียงและข้อความสนทนาทั้งหมดถูกเข้ารหัสและจัดเก็บภายในประเทศไทยตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA)
                </span>
              </div>

              <div className="row-2">
                <label className="input-group">
                  ระยะเวลาเก็บไฟล์เสียง (วัน)
                  <select
                    value={pdpaForm.audioRetentionDays}
                    onChange={(e) => setPdpaForm({ ...pdpaForm, audioRetentionDays: Number(e.target.value) })}
                    disabled={savingPdpa}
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
                    disabled={savingPdpa}
                  >
                    <option value={30}>30 วัน</option>
                    <option value={60}>60 วัน</option>
                    <option value={90}>90 วัน (แนะนำ)</option>
                    <option value={180}>180 วัน</option>
                  </select>
                </label>
              </div>

              <div className="divider-top">
                <label className="switch-row">
                  <span>ลบไฟล์เสียงและข้อความสนทนาอัตโนมัติเมื่อครบกำหนด</span>
                  <span className="switch">
                    <input
                      type="checkbox"
                      checked={pdpaForm.autoPurgeEnabled}
                      onChange={(e) => setPdpaForm({ ...pdpaForm, autoPurgeEnabled: e.target.checked })}
                      disabled={savingPdpa}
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
                      disabled={savingPdpa}
                    />
                    <span />
                  </span>
                </label>
              </div>

              <div className="form-actions divider-top">
                <button type="submit" className="btn btn-primary btn-sm" disabled={savingPdpa}>
                  {savingPdpa ? <Spinner /> : <CheckIcon />}
                  {savingPdpa ? 'กำลังบันทึก…' : 'บันทึกนโยบาย PDPA'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handlePurgeNow}
                  disabled={purging}
                >
                  {purging ? <Spinner /> : <TrashIcon />}
                  {purging ? 'กำลังลบข้อมูล…' : 'ทดสอบลบไฟล์เสียง/ข้อความทันที'}
                </button>
              </div>

              <div className="divider-top text-xs text-muted" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
                <strong className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  ผู้ติดต่อประสานงานโครงการ
                </strong>
                <span>คุณชญาภา วิมลเศรษฐ · บริษัท อินโนเวสเตอร์ จำกัด (INNOVESTOR CO., LTD.)</span>
                <span>อีเมล: chayapha@inno-brand.com · โทร: 090-946-3991</span>
              </div>
            </form>
          )}
        </FadeIn>
      )}
    </main>
  );
}
