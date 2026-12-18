'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useData } from '@/lib/store.jsx';
import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  PhoneIcon,
  PlayIcon,
  RefreshIcon,
  ShieldIcon,
  StopIcon,
  VolumeIcon,
} from '@/components/Icons.jsx';
import {
  AlertBanner,
  CallTracker,
  EmptyState,
  LoanTypeTag,
  Skeleton,
  Spinner,
  StageBadge,
} from '@/components/ui.jsx';
import { FadeIn, NumberTicker } from '@/components/MotionUI.jsx';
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
  const { calls, borrowers, campaign, loading, retryWebhook, simulateOutboundCall, syncBotnoiCall } = useData();
  const [filter, setFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(calls[0]?.id || null);
  const [playingId, setPlayingId] = useState(null);
  const [syncingId, setSyncingId] = useState(null);
  const [retryingId, setRetryingId] = useState(null);
  const [toast, setToast] = useState('');
  const [errState, setErrState] = useState(null);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const counts = useMemo(
    () => ({
      all: calls.length,
      answered: calls.filter((c) => c.call_status === 'answered').length,
      retry: calls.filter((c) => c.stage === 'retry_scheduled').length,
      wrong_person: calls.filter((c) => c.stage === 'wrong_person').length,
      failed: calls.filter((c) => c.stage === 'failed').length,
    }),
    [calls],
  );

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
  const ringCircumference = 2 * Math.PI * 27;

  const answeredCount = calls.filter((c) => c.identity_verified).length;
  const retryCount = counts.retry;
  const failedCount = counts.failed;
  const unpaidPilot = borrowers.filter((b) => b.payment_status === 'unpaid' && b.is_pilot);

  function triggerQuickSim(scenario) {
    setErrState(null);
    const target = unpaidPilot[0] || borrowers.find((b) => b.payment_status === 'unpaid');
    if (!target) {
      setErrState({
        message: 'ไม่มีรายชื่อผู้กู้ที่สถานะ "ยังไม่ชำระ" สำหรับจำลองการโทร',
        hint: 'เพิ่มรายชื่อผู้กู้ใหม่หรือสลับสถานะการชำระในหน้ารายชื่อผู้กู้ก่อนเริ่มจำลองโทรออก',
        linkHref: '/customers',
        linkLabel: 'ไปหน้ารายชื่อผู้กู้',
      });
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
    setErrState(null);
    setRetryingId(callId);
    try {
      await retryWebhook(callId);
      setToast('ส่งผลลัพธ์สายเข้า Webhook ของบริษัท InnoHome ใหม่เรียบร้อยแล้ว');
      window.setTimeout(() => setToast(''), 4000);
    } catch (err) {
      setErrState({
        message: err.message || 'ส่งผลเข้า Webhook ใหม่ไม่สำเร็จ',
        hint: 'ตรวจสอบ Webhook Endpoint URL และ Signing Secret ในหน้าตั้งค่า Webhook & PDPA',
        linkHref: '/settings',
        linkLabel: 'ตรวจสอบตั้งค่า Webhook',
      });
    } finally {
      setRetryingId(null);
    }
  }

  async function handleSyncBotnoi(callId) {
    setErrState(null);
    setSyncingId(callId);
    try {
      const res = await syncBotnoiCall(callId);
      setToast(`ซิงก์สถานะจาก Botnoi สำเร็จ (สถานะ: ${res?.botnoi?.status || res?.call?.call_status || 'updated'})`);
      window.setTimeout(() => setToast(''), 4000);
    } catch (err) {
      setErrState({
        message: err.message || 'ซิงก์สถานะสายจาก Botnoi ไม่สำเร็จ',
        hint: 'ตรวจสอบการเชื่อมต่อ Botnoi API Key และ Agent ID ในหน้าตั้งค่า',
        linkHref: '/settings',
        linkLabel: 'ไปหน้าตั้งค่า Botnoi',
      });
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
    <main id="main-content" className="main">
      <header className="page-header">
        <div className="page-title">
          <span className="eyebrow">{formatLongToday()}</span>
          <h1>{greeting()} · คอนโซลแจ้งเตือนครบงวด</h1>
        </div>
        <div className="actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => triggerQuickSim('answered')}>
            <PhoneIcon width={16} height={16} /> จำลองโทรเตือน
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => triggerQuickSim('wrong_person')}>
            <ShieldIcon width={16} height={16} /> จำลองไม่ใช่เจ้าตัว
          </button>
          <Link href="/customers" className="btn btn-ghost btn-sm">
            จัดการรายชื่อผู้กู้
          </Link>
        </div>
      </header>

      {toast && (
        <AlertBanner variant="success" message={toast} onDismiss={() => setToast('')} />
      )}
      {errState && (
        <AlertBanner
          variant="error"
          message={errState.message}
          hint={errState.hint}
          onDismiss={() => setErrState(null)}
          action={
            errState.linkHref ? (
              <Link href={errState.linkHref} className="btn btn-secondary btn-sm">
                {errState.linkLabel}
              </Link>
            ) : null
          }
        />
      )}

      {/* Clean Campaign & Quota Summary */}
      <section className="summary-strip" aria-label="สรุปแคมเปญและโควตานาที">
        <div className="summary-strip-copy">
          <div>
            <span className="tag tag-dark-accent">
              {campaign.pilotMode ? 'โหมดทดลอง Pilot 5–10 ราย' : 'เปิดใช้งานแจ้งเตือนอัตโนมัติ'}
            </span>
          </div>
          <h2>AIS AI Voice Bot · โทรเตือนล่วงหน้า {campaign.daysBeforeDue} วันก่อนครบงวด</h2>
          <div className="summary-meta-list">
            <span>
              Caller ID: <strong className="num">{campaign.callerId}</strong>
            </span>
            <span>เฉพาะรายที่ยังไม่ชำระ</span>
            <span>
              ไม่รับสายโทรซ้ำ <strong>{campaign.maxRetries} ครั้ง</strong>
            </span>
            <span>
              กลุ่ม Pilot พร้อมโทร <strong className="num">{unpaidPilot.length} ราย</strong>
            </span>
          </div>
        </div>

        <div className="quota-panel">
          <div className="usage-ring" aria-hidden="true">
            <svg width="64" height="64" viewBox="0 0 64 64">
              <circle cx="32" cy="32" r="27" fill="none" className="usage-ring-track" strokeWidth="5" />
              <circle
                cx="32"
                cy="32"
                r="27"
                fill="none"
                className="usage-ring-fill"
                strokeWidth="5"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringCircumference * (1 - usagePct / 100)}
                strokeLinecap="round"
              />
            </svg>
            <span className="usage-ring-label num">{usagePct}%</span>
          </div>
          <div className="quota-panel-copy">
            <span className="quota-panel-label">โควตานาทีคงเหลือเดือนนี้</span>
            <span className="quota-panel-value num">
              <NumberTicker value={remainingMinutes} /> <small>/ {MONTHLY_MINUTES} นาที</small>
            </span>
            <span className="quota-panel-label">แพ็กเกจ Starter · 40–60 สาย/เดือน</span>
          </div>
        </div>
      </section>

      {/* Stat Cards */}
      <section className="stat-grid" aria-label="ตัวเลขสรุปการโทร">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card stat">
              <Skeleton width="60%" height={14} />
              <Skeleton width="40%" height={32} />
              <Skeleton width="80%" height={12} />
            </div>
          ))
        ) : (
          <>
            <article className="card stat">
              <div className="stat-top">
                <span className="stat-label">สายโทรออกทั้งหมด</span>
                <span className="stat-icon">
                  <PhoneIcon width={16} height={16} />
                </span>
              </div>
              <div className="stat-value">
                <NumberTicker value={calls.length} />
              </div>
              <span className="stat-sub">เฉลี่ย 1–2 นาที/สาย · ภาษาไทย</span>
            </article>

            <article className="card stat stat-tone-ok">
              <div className="stat-top">
                <span className="stat-label">ยืนยันตัวตนสำเร็จ</span>
                <span className="stat-icon tone-ok">
                  <CheckIcon width={16} height={16} />
                </span>
              </div>
              <div className="stat-value tone-ok">
                <NumberTicker value={answeredCount} />
              </div>
              <span className="stat-sub">แจ้งเตือนครบงวดเรียบร้อย</span>
            </article>

            <article className="card stat stat-tone-warn">
              <div className="stat-top">
                <span className="stat-label">รอโทรซ้ำครั้งที่ 2</span>
                <span className="stat-icon tone-warn">
                  <ClockIcon width={16} height={16} />
                </span>
              </div>
              <div className={'stat-value' + (retryCount > 0 ? ' tone-warn' : '')}>
                <NumberTicker value={retryCount} />
              </div>
              <span className="stat-sub">ไม่รับสายรอบแรก โทรซ้ำได้อีก 1 ครั้ง</span>
            </article>

            <article className="card stat stat-tone-fail">
              <div className="stat-top">
                <span className="stat-label">ส่ง Webhook พลาด</span>
                <span className="stat-icon tone-fail">
                  <AlertIcon width={16} height={16} />
                </span>
              </div>
              <div className={'stat-value' + (failedCount > 0 ? ' tone-fail' : '')}>
                <NumberTicker value={failedCount} />
              </div>
              <span className="stat-sub">
                {failedCount > 0 ? 'กดส่งใหม่ได้ทันทีในรายละเอียดด้านล่าง' : 'ส่งผลเข้าระบบครบทุกรายการ'}
              </span>
            </article>
          </>
        )}
      </section>

      {/* Split View: Call List + Detail */}
      <section className="split" aria-label="ประวัติและรายละเอียดการโทร">
        <div className="card">
          <div className="card-head">
            <h2>ประวัติการโทรออกล่าสุด</h2>
            <div className="pills" role="tablist" aria-label="กรองประวัติการโทร">
              {FILTERS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={filter === key}
                  className={'pill' + (filter === key ? ' active' : '')}
                  onClick={() => setFilter(key)}
                >
                  {label}
                  <span className="count num">{counts[key]}</span>
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} height={56} />
              ))}
            </div>
          ) : filteredCalls.length === 0 ? (
            <EmptyState
              title="ไม่พบสายโทรออกในหมวดนี้"
              description={
                filter !== 'all'
                  ? 'ลองเปลี่ยนตัวกรองกลับไปดูรายการทั้งหมด หรือจำลองสายโทรออกใหม่'
                  : 'ยังไม่มีประวัติการโทรออก กดปุ่มจำลองโทรเตือนด้านบนเพื่อดูตัวอย่างการทำงาน'
              }
              action={
                filter !== 'all' ? (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFilter('all')}>
                    แสดงสายทั้งหมด
                  </button>
                ) : (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => triggerQuickSim('answered')}>
                    <PhoneIcon width={16} height={16} /> จำลองสายแรก
                  </button>
                )
              }
            />
          ) : (
            <ul className="rows">
              {filteredCalls.map((call) => (
                <li key={call.id}>
                  <button
                    type="button"
                    className={'call-row' + (activeCall?.id === call.id ? ' active' : '')}
                    aria-pressed={activeCall?.id === call.id}
                    onClick={() => setSelectedId(call.id)}
                  >
                    <span className="avatar" aria-hidden="true">
                      {initialOf(call.borrower_name)}
                    </span>
                    <span className="call-main">
                      <span className="call-line1">
                        <span className="call-name">{call.borrower_name}</span>
                        <span className="call-contract num">{call.contract_no}</span>
                      </span>
                      <span className="call-line2">
                        <LoanTypeTag type={call.loan_type} />
                        <span className="text-xs text-muted num">{formatMoney(call.amount_due)}</span>
                        <span className="text-xs text-muted num">
                          · ครั้งที่ {call.attempt}/{call.max_attempts}
                        </span>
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
        <aside className="card detail" aria-label="รายละเอียดสายโทรออก">
          {loading ? (
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <Skeleton width="55%" height={24} />
              <Skeleton width="80%" height={14} />
              <Skeleton height={80} />
              <Skeleton height={120} />
            </div>
          ) : !activeCall ? (
            <EmptyState
              title="ยังไม่ได้เลือกรายการสายโทรออก"
              description="คลิกเลือกรายชื่อผู้กู้จากรายการด้านซ้ายเพื่อดูบทสนทนา สรุปผล AI และสถานะ Webhook"
            />
          ) : (
            <>
              <div className="detail-header">
                <div className="detail-identity">
                  <span className="avatar" aria-hidden="true">
                    {initialOf(activeCall.borrower_name)}
                  </span>
                  <div className="detail-title">
                    <h2>{activeCall.borrower_name}</h2>
                    <div className="detail-meta">
                      <span className="num">{formatPhone(activeCall.target_phone)}</span>
                      <span className="num">สัญญา {activeCall.contract_no}</span>
                      <span className="num">{formatDuration(durationSec(activeCall))}</span>
                    </div>
                  </div>
                </div>
                <div className="detail-header-actions">
                  <StageBadge call={activeCall} />
                  {activeCall.external_call_id && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={syncingId === activeCall.id}
                      onClick={() => handleSyncBotnoi(activeCall.id)}
                    >
                      {syncingId === activeCall.id ? <Spinner /> : <RefreshIcon />}
                      {syncingId === activeCall.id ? 'กำลังซิงก์…' : 'ซิงก์ Botnoi'}
                    </button>
                  )}
                </div>
              </div>

              <FadeIn contentKey={activeCall.id} className="detail-body">
                <CallTracker call={activeCall} />

                {activeCall.stage === 'failed' && (
                  <AlertBanner
                    variant="error"
                    title="ส่งผลเข้า Webhook บริษัทไม่สำเร็จ"
                    message={activeCall.webhook_error || 'ระบบปลายทางไม่ตอบสนอง'}
                    hint="สามารถกดส่งซ้ำได้ทันที หรือตรวจสอบ URL ในหน้าตั้งค่า Webhook"
                    action={
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={retryingId === activeCall.id}
                        onClick={() => handleRetryWebhook(activeCall.id)}
                      >
                        {retryingId === activeCall.id ? <Spinner /> : <RefreshIcon />}
                        {retryingId === activeCall.id ? 'กำลังส่ง…' : 'ส่งใหม่'}
                      </button>
                    }
                  />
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
                  <div className="detail-section">
                    <span className="section-label">สรุปผลหลังวางสาย (AI Summary)</span>
                    <div className="summary-callout">{activeCall.summary}</div>
                  </div>
                )}

                {activeCall.recording_url && !activeCall.pdpa_purged && (
                  <div className="detail-section">
                    <span className="section-label">ไฟล์เสียงบันทึกสนทนา (จัดเก็บในไทย)</span>
                    <div className="audio-bar">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handlePlayAudio(activeCall)}
                      >
                        {playingId === activeCall.id ? <StopIcon /> : <PlayIcon />}
                        {playingId === activeCall.id ? 'หยุดฟัง' : 'ฟังเสียงจำลอง'}
                      </button>
                      <div className="audio-meta">
                        {playingId === activeCall.id && (
                          <span className="tag tag-accent">
                            <VolumeIcon width={14} height={14} /> กำลังเล่น
                          </span>
                        )}
                        <span className="truncate">{activeCall.recording_url.split('/').pop()}</span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="detail-section">
                  <span className="section-label">ถอดเสียงสนทนาภาษาไทย</span>
                  {activeCall.pdpa_purged ? (
                    <p className="text-sm text-muted">ข้อความสนทนาถูกลบออกแล้วตามระยะเวลาจัดเก็บข้อมูล PDPA</p>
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
                    <p className="text-sm text-muted">ไม่มีบทสนทนา (สายไม่รับหรือกำลังรอโทรซ้ำ)</p>
                  )}
                </div>
              </FadeIn>
            </>
          )}
        </aside>
      </section>
    </main>
  );
}
