'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useData } from '@/lib/store.jsx';
import { BrandMark, SoundWaves } from '@/components/Brand.jsx';
import { AlertIcon, CheckIcon, ClockIcon, PhoneIcon, PlayIcon, RefreshIcon, ShieldIcon } from '@/components/Icons.jsx';
import { CallTracker, LoanTypeTag, StageBadge } from '@/components/ui.jsx';
import {
  BlurFadeText,
  NumberTicker,
  ShimmerButton,
  SpotlightCard,
  VoiceWaveform,
} from '@/components/MotionUI.jsx';
import { formatPhone } from '@/lib/phone.js';
import {
  MONTHLY_MINUTES,
  durationSec,
  formatDate,
  formatDuration,
  formatLongToday,
  formatMoney,
  formatTime,
  greeting,
  initialOf,
  monthMinutesUsed,
  speakThaiDemo,
} from '@/lib/format.js';

const FILTERS = [
  ['all', 'ทั้งหมด'],
  ['answered', 'รับสาย & ยืนยันตัวตน'],
  ['retry', 'รอโทรซ้ำครั้งที่ 2'],
  ['wrong_person', 'ไม่ใช่เจ้าตัว (PDPA)'],
  ['failed', 'ส่ง Webhook พลาด'],
];

export default function DashboardPage() {
  const { calls, borrowers, campaign, retryWebhook, simulateOutboundCall, syncBotnoiCall } = useData();
  const [filter, setFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(calls[0]?.id || null);
  const [playingId, setPlayingId] = useState(null);
  const [syncingId, setSyncingId] = useState(null);
  const [toast, setToast] = useState('');
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const filteredCalls = useMemo(() => {
    return calls.filter((c) => {
      if (filter === 'answered') return c.call_status === 'answered';
      if (filter === 'retry') return c.stage === 'retry_scheduled';
      if (filter === 'wrong_person') return c.stage === 'wrong_person';
      if (filter === 'failed') return c.stage === 'failed';
      return true;
    });
  }, [calls, filter]);

  const activeCall = useMemo(
    () => filteredCalls.find((c) => c.id === selectedId) || filteredCalls[0] || null,
    [filteredCalls, selectedId],
  );

  const usedMinutes = monthMinutesUsed(calls);
  const remainingMinutes = Math.max(0, MONTHLY_MINUTES - usedMinutes);
  const usagePct = Math.min(100, Math.round((usedMinutes / MONTHLY_MINUTES) * 100));
  const ringCircumference = 2 * Math.PI * 33;

  const answeredCount = calls.filter((c) => c.identity_verified).length;
  const retryCount = calls.filter((c) => c.stage === 'retry_scheduled').length;
  const failedCount = calls.filter((c) => c.stage === 'failed').length;
  const unpaidPilot = borrowers.filter((b) => b.payment_status === 'unpaid' && b.is_pilot);

  function triggerQuickSim(scenario) {
    setErrMsg('');
    const target = unpaidPilot[0] || borrowers.find((b) => b.payment_status === 'unpaid');
    if (!target) {
      setErrMsg('ไม่มีรายชื่อผู้กู้ที่ยังไม่ชำระ กรุณาเพิ่มผู้กู้หรือเปลี่ยนสถานะในหน้ารายชื่อผู้กู้ก่อนจำลองโทร');
      return;
    }
    const created = simulateOutboundCall(target, scenario);
    if (created) {
      setSelectedId(created.id);
      setFilter('all');
      setToast(`จำลองโทรออกหา ${target.name} (${target.contract_no}) เรียบร้อยแล้ว`);
      window.setTimeout(() => setToast(''), 4000);
    }
  }

  async function handleRetryWebhook(callId) {
    setErrMsg('');
    try {
      await retryWebhook(callId);
      setToast('ส่งผลลัพธ์สายเข้า Webhook ของบริษัท InnoHome ใหม่เรียบร้อยแล้ว');
      window.setTimeout(() => setToast(''), 4000);
    } catch (err) {
      setErrMsg(err.message || 'ส่ง Webhook ใหม่ไม่สำเร็จ');
    }
  }

  async function handleSyncBotnoi(callId) {
    setErrMsg('');
    setSyncingId(callId);
    try {
      const res = await syncBotnoiCall(callId);
      setToast(`ซิงก์สถานะจาก Botnoi สำเร็จ (สถานะ: ${res?.botnoi?.status || res?.call?.call_status || 'updated'})`);
      window.setTimeout(() => setToast(''), 4000);
    } catch (err) {
      setErrMsg(err.message || 'ซิงก์สถานะสายจาก Botnoi ไม่สำเร็จ');
    } finally {
      setSyncingId(null);
    }
  }

  function handlePlayAudio(call) {
    if (!call) return;
    if (playingId === call.id) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
      setPlayingId(null);
      return;
    }
    const text =
      call.transcript?.map((t) => t.text).join(' ') ||
      call.summary ||
      'ไม่มีข้อความเสียงสำหรับสายนี้';
    setPlayingId(call.id);
    speakThaiDemo(text, () => setPlayingId(null));
  }

  return (
    <main className="main">
      <header className="page-header">
        <div className="page-title">
          <span className="eyebrow">{formatLongToday()}</span>
          <h1>{greeting()} · คอนโซลแจ้งเตือนครบงวด InnoHome</h1>
        </div>
        <div className="actions">
          <ShimmerButton className="btn btn-brand btn-sm" onClick={() => triggerQuickSim('answered')}>
            <PhoneIcon width={16} height={16} /> จำลองโทรเตือน (รับสาย)
          </ShimmerButton>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => triggerQuickSim('wrong_person')}>
            <ShieldIcon width={16} height={16} /> จำลองไม่ใช่เจ้าตัว (PDPA)
          </button>
          <Link href="/customers" className="btn btn-dark btn-sm">
            จัดการรายชื่อผู้กู้
          </Link>
        </div>
      </header>

      {toast && <div className="alert" role="status">{toast}</div>}
      {errMsg && <div className="alert alert-err" role="alert">{errMsg}</div>}

      {/* Hero Banner */}
      <SpotlightCard as="section" tone="dark" className="hero-banner">
        <SoundWaves opacity={0.14} />
        <div className="hero-left">
          <span className="hero-bot"><BrandMark size={44} /></span>
          <div className="hero-copy">
            <h2>AIS AI Voice Bot · โทรเตือนล่วงหน้า {campaign.daysBeforeDue} วันก่อนครบงวด</h2>
            <p>
              โชว์เบอร์บริษัท <strong>{campaign.callerId}</strong> · เฉพาะรายที่ยังไม่ชำระ · ไม่รับสายโทรซ้ำอีก{' '}
              <strong>{campaign.maxRetries} ครั้ง</strong> · กลุ่มทดลอง Pilot พร้อมโทร{' '}
              <strong>{unpaidPilot.length} ราย</strong>
            </p>
          </div>
        </div>
        <div className="usage">
          <div className="usage-ring">
            <svg width="78" height="78" viewBox="0 0 78 78">
              <circle cx="39" cy="39" r="33" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="6" />
              <circle
                cx="39"
                cy="39"
                r="33"
                fill="none"
                stroke="#6CC21A"
                strokeWidth="6"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringCircumference * (1 - usagePct / 100)}
                strokeLinecap="round"
              />
            </svg>
            <span className="num"><NumberTicker value={usagePct} suffix="%" animateOnMount /></span>
          </div>
          <div className="usage-text">
            <span className="label">โควตานาทีคงเหลือเดือนนี้</span>
            <span className="value num">
              <NumberTicker value={remainingMinutes} animateOnMount /> <small>/ {MONTHLY_MINUTES} นาที</small>
            </span>
            <span className="label">รองรับ 40–60 สาย/เดือน</span>
          </div>
        </div>
      </SpotlightCard>

      {/* Stat Cards */}
      <section className="stat-grid">
        <SpotlightCard as="article" className="card stat">
          <div className="stat-top">
            <span className="stat-label">สายโทรออกทั้งหมด</span>
            <span className="stat-icon"><PhoneIcon width={18} height={18} /></span>
          </div>
          <div className="stat-value"><NumberTicker value={calls.length} animateOnMount /></div>
          <span className="stat-sub">เฉลี่ย 1–2 นาที/สาย · ภาษาไทย</span>
        </SpotlightCard>
        <SpotlightCard as="article" className="card stat">
          <div className="stat-top">
            <span className="stat-label">ยืนยันตัวตนสำเร็จ</span>
            <span className="stat-icon tone-ok"><CheckIcon width={18} height={18} /></span>
          </div>
          <div className="stat-value"><NumberTicker value={answeredCount} animateOnMount /></div>
          <span className="stat-sub">แจ้งเตือนครบงวดเรียบร้อย</span>
        </SpotlightCard>
        <SpotlightCard as="article" className="card stat">
          <div className="stat-top">
            <span className="stat-label">รอโทรซ้ำครั้งที่ 2</span>
            <span className="stat-icon tone-warn"><ClockIcon width={18} height={18} /></span>
          </div>
          <div className="stat-value"><NumberTicker value={retryCount} animateOnMount /></div>
          <span className="stat-sub">ไม่รับสายรอบแรก โทรซ้ำได้อีก 1 ครั้ง</span>
        </SpotlightCard>
        <SpotlightCard as="article" className="card stat">
          <div className="stat-top">
            <span className="stat-label">ส่ง Webhook พลาด</span>
            <span className="stat-icon tone-fail"><AlertIcon width={18} height={18} /></span>
          </div>
          <div className="stat-value"><NumberTicker value={failedCount} animateOnMount /></div>
          <span className="stat-sub">{failedCount > 0 ? 'กดส่งใหม่ได้ทันทีด้านล่าง' : 'ส่งผลเข้าระบบครบทุกรายการ'}</span>
        </SpotlightCard>
      </section>

      {/* Split View: Call List + Detail */}
      <section className="split">
        <div className="card">
          <div className="card-head">
            <h2>ประวัติการโทรออกล่าสุด</h2>
            <div className="pills">
              {FILTERS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={'pill' + (filter === key ? ' active' : '')}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredCalls.length === 0 ? (
            <div className="empty">ไม่มีรายการสายโทรออกในหมวดนี้</div>
          ) : (
            <ul className="rows">
              {filteredCalls.map((call) => (
                <li key={call.id}>
                  <button
                    type="button"
                    className={'call-row' + (activeCall?.id === call.id ? ' active' : '')}
                    onClick={() => setSelectedId(call.id)}
                  >
                    <span className="avatar">{initialOf(call.borrower_name)}</span>
                    <span className="call-main">
                      <span className="call-line1">
                        <span className="call-name">{call.borrower_name}</span>
                        <span className="call-company num">{call.contract_no}</span>
                      </span>
                      <span className="call-line2">
                        <LoanTypeTag type={call.loan_type} />
                        <span className="small muted num">{formatMoney(call.amount_due)}</span>
                        <span className="small muted">· ครั้งที่ {call.attempt}/{call.max_attempts}</span>
                      </span>
                    </span>
                    <span className="call-side">
                      <span className="call-time num">{formatTime(call.started_at)}</span>
                      <StageBadge call={call} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Detail Panel */}
        <aside className="card detail">
          {!activeCall ? (
            <div className="empty">เลือกรายการสายโทรออกเพื่อดูรายละเอียด ถอดเสียง และสถานะ Webhook</div>
          ) : (
            <>
              <div className="detail-hero">
                <div className="detail-title">
                  <h2>{activeCall.borrower_name}</h2>
                  <div className="detail-meta">
                    <span className="num">{formatPhone(activeCall.target_phone)}</span>
                    <span>สัญญา {activeCall.contract_no}</span>
                    <span>{formatDuration(durationSec(activeCall))}</span>
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
                  <StageBadge call={activeCall} />
                  {activeCall.external_call_id && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={syncingId === activeCall.id}
                      onClick={() => handleSyncBotnoi(activeCall.id)}
                    >
                      <RefreshIcon /> {syncingId === activeCall.id ? 'กำลังซิงก์…' : 'ซิงก์ Botnoi'}
                    </button>
                  )}
                </div>
              </div>

              <div className="detail-body">
                <BlurFadeText as="div" textKey={activeCall.id} className="block" style={{ display: 'flex', gap: 18 }}>
                <CallTracker call={activeCall} />

                {activeCall.stage === 'failed' && activeCall.webhook_error && (
                  <div className="fail-box" role="alert">
                    <AlertIcon />
                    <div>
                      <strong>ส่งผลเข้า Webhook บริษัทไม่สำเร็จ</strong>
                      <p style={{ marginTop: 4 }}>{activeCall.webhook_error}</p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-dark btn-sm"
                      onClick={() => handleRetryWebhook(activeCall.id)}
                    >
                      <RefreshIcon /> ส่ง Webhook ใหม่
                    </button>
                  </div>
                )}

                <div className="field-grid">
                  <div className="field">
                    <span className="field-label">ประเภทสินเชื่อ</span>
                    <span className="field-value">สินเชื่อ{activeCall.loan_type}</span>
                  </div>
                  <div className="field">
                    <span className="field-label">ยอดครบกำหนดชำระ</span>
                    <span className="field-value num">{formatMoney(activeCall.amount_due)}</span>
                  </div>
                  <div className="field">
                    <span className="field-label">วันครบกำหนดงวด</span>
                    <span className="field-value num">{formatDate(activeCall.due_date)}</span>
                  </div>
                  <div className="field">
                    <span className="field-label">ยืนยันชื่อผู้รับสาย (PDPA)</span>
                    <span className="field-value">
                      {activeCall.identity_verified ? 'ยืนยันตัวตนผ่านแล้ว' : 'ยังไม่ผ่าน / ไม่เปิดเผยยอด'}
                    </span>
                  </div>
                  <div className="field">
                    <span className="field-label">เบอร์ที่โชว์ปลายทาง (Caller ID)</span>
                    <span className="field-value num">{formatPhone(activeCall.caller_id)}</span>
                  </div>
                  <div className="field">
                    <span className="field-label">ลบไฟล์เสียงอัตโนมัติ (PDPA)</span>
                    <span className="field-value num">
                      {activeCall.pdpa_purged ? 'ลบข้อมูลแล้ว' : formatDate(activeCall.pdpa_expires_at)}
                    </span>
                  </div>
                </div>

                {activeCall.summary && (
                  <div className="block">
                    <span className="section-label">สรุปผลหลังวางสาย (AI Summary)</span>
                    <div className="summary">{activeCall.summary}</div>
                  </div>
                )}

                {activeCall.recording_url && !activeCall.pdpa_purged && (
                  <div className="block">
                    <span className="section-label">ไฟล์เสียงบันทึกสนทนา (จัดเก็บในไทย)</span>
                    <div className="audio-bar">
                      <button
                        type="button"
                        className="btn btn-dark btn-sm"
                        onClick={() => handlePlayAudio(activeCall)}
                      >
                        <PlayIcon /> {playingId === activeCall.id ? 'หยุดฟัง' : 'ฟังเสียงจำลอง'}
                      </button>
                      <VoiceWaveform active={playingId === activeCall.id} tone="light" bars={12} />
                      <span
                        className="small muted"
                        style={{
                          minWidth: 0,
                          flex: '1 1 120px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          textAlign: 'right',
                        }}
                      >
                        {activeCall.recording_url.split('/').pop()}
                      </span>
                    </div>
                  </div>
                )}

                <div className="block">
                  <span className="section-label">ถอดเสียงสนทนาภาษาไทย</span>
                  {activeCall.pdpa_purged ? (
                    <p className="small muted">ข้อความสนทนาถูกลบออกแล้วตามระยะเวลาจัดเก็บข้อมูล PDPA</p>
                  ) : activeCall.transcript?.length ? (
                    <div className="transcript">
                      {activeCall.transcript.map((item, idx) => (
                        <div key={idx} className={`bubble-wrap ${item.role}`}>
                          <span className="bubble-who">
                            {item.role === 'bot' ? 'AIS AI Voice Bot' : activeCall.borrower_name}
                          </span>
                          <div className="bubble">{item.text}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="small muted">ไม่มีบทสนทนา (สายไม่รับหรือกำลังรอโทรซ้ำ)</p>
                  )}
                </div>
                </BlurFadeText>
              </div>
            </>
          )}
        </aside>
      </section>
    </main>
  );
}
