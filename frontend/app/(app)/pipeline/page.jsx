'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useData } from '@/lib/store.jsx';
import { RefreshIcon, SearchIcon, XIcon } from '@/components/Icons.jsx';
import {
  AlertBanner,
  CallTracker,
  EmptyState,
  LoanTypeTag,
  Skeleton,
  Spinner,
} from '@/components/ui.jsx';
import { formatMoney, formatTime, initialOf } from '@/lib/format.js';
import { formatPhone } from '@/lib/phone.js';

const COLUMNS = [
  { key: 'retry_scheduled', title: 'รอโทรซ้ำครั้งที่ 2', sub: 'ไม่รับสายรอบแรก โทรซ้ำได้อีก 1 ครั้ง', tone: 'warn' },
  { key: 'dialing', title: 'กำลังโทร / ถอดเสียง', sub: 'AIS Voice Bot กำลังทำงาน', tone: 'info' },
  { key: 'wrong_person', title: 'ไม่ใช่เจ้าตัว (PDPA)', sub: 'วางสายสุภาพ ไม่เปิดเผยยอด', tone: 'neutral' },
  { key: 'failed', title: 'ส่ง Webhook ไม่สำเร็จ', sub: 'กดส่งใหม่เข้าระบบ InnoHome ได้', tone: 'fail' },
  { key: 'sent', title: 'เสร็จสมบูรณ์', sub: 'ส่งผล + สรุป + ไฟล์เสียงแล้ว', tone: 'ok' },
];

export default function PipelinePage() {
  const { calls, loading, retryWebhook } = useData();
  const [query, setQuery] = useState('');
  const [retryingId, setRetryingId] = useState(null);
  const [notice, setNotice] = useState('');
  const [errMsg, setErrMsg] = useState('');

  async function handleRetry(callId) {
    setNotice('');
    setErrMsg('');
    setRetryingId(callId);
    try {
      await retryWebhook(callId);
      setNotice('ส่งผลเข้า Webhook บริษัทใหม่เรียบร้อยแล้ว');
      window.setTimeout(() => setNotice(''), 4000);
    } catch (err) {
      setErrMsg(err.message || 'ส่ง Webhook ใหม่ไม่สำเร็จ');
    } finally {
      setRetryingId(null);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return calls;
    return calls.filter(
      (c) =>
        c.borrower_name?.toLowerCase().includes(q) ||
        c.contract_no?.toLowerCase().includes(q) ||
        c.target_phone?.includes(q) ||
        c.summary?.toLowerCase().includes(q),
    );
  }, [calls, query]);

  return (
    <main id="main-content" className="main main-wide">
      <header className="page-header">
        <div className="page-title">
          <span className="eyebrow">Outbound Call Pipeline</span>
          <h1>สถานะการโทรแจ้งเตือน & การส่ง Webhook</h1>
        </div>
        <div className="search">
          <SearchIcon />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาชื่อผู้กู้ เลขที่สัญญา หรือเบอร์โทร…"
            aria-label="ค้นหารายการในบอร์ดสถานะการโทร"
          />
          {query && (
            <button
              type="button"
              className="btn btn-ghost btn-icon-sm"
              style={{ width: 28, minWidth: 28, height: 28 }}
              onClick={() => setQuery('')}
              aria-label="ล้างคำค้นหา"
            >
              <XIcon width={14} height={14} />
            </button>
          )}
        </div>
      </header>

      {notice && <AlertBanner variant="success" message={notice} onDismiss={() => setNotice('')} />}
      {errMsg && (
        <AlertBanner
          variant="error"
          message={errMsg}
          hint="ตรวจสอบปลายทาง Webhook URL และ Signing Secret ในหน้าตั้งค่าแล้วลองส่งใหม่อีกครั้ง"
          onDismiss={() => setErrMsg('')}
          action={
            <Link href="/settings" className="btn btn-secondary btn-sm">
              ตรวจสอบตั้งค่า
            </Link>
          }
        />
      )}

      {!loading && query.trim() && filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            title={`ไม่พบรายการที่ตรงกับ "${query.trim()}"`}
            description="ลองค้นหาด้วยชื่อผู้กู้ เลขที่สัญญา หรือเบอร์มือถือ หรือล้างคำค้นหาเพื่อดูรายการทั้งหมด"
            action={
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setQuery('')}>
                ล้างคำค้นหา
              </button>
            }
          />
        </div>
      ) : (
        <section className="kanban" aria-label="บอร์ดสถานะการโทร">
          {COLUMNS.map((col) => {
            const items = filtered.filter((c) => {
              if (col.key === 'dialing') {
                return c.stage === 'dialing' || c.stage === 'queued' || c.stage === 'transcribed';
              }
              return c.stage === col.key;
            });
            return (
              <div key={col.key} className={`kanban-col tone-${col.tone}`}>
                <div className="kanban-head">
                  <div>
                    <div className="kanban-head-title">
                      <span className={`kanban-dot ${col.tone}`} aria-hidden="true" />
                      <h2>{col.title}</h2>
                    </div>
                    <span className="kanban-sub">{col.sub}</span>
                  </div>
                  <span className="kanban-count num">{loading ? '–' : items.length}</span>
                </div>

                {loading ? (
                  <div className="kanban-card">
                    <Skeleton width="70%" height={16} />
                    <Skeleton width="50%" height={12} />
                    <Skeleton height={44} />
                  </div>
                ) : items.length === 0 ? (
                  <EmptyState compact title="ไม่มีรายการในขั้นตอนนี้" />
                ) : (
                  items.map((call) => (
                    <article key={call.id} className="kanban-card">
                      <div className="kanban-card-head">
                        <span className="avatar avatar-sm" aria-hidden="true">
                          {initialOf(call.borrower_name)}
                        </span>
                        <div className="kanban-card-title">
                          <strong>{call.borrower_name}</strong>
                          <span className="num">
                            {call.contract_no} · {formatPhone(call.target_phone)}
                          </span>
                        </div>
                      </div>

                      <div className="kanban-card-meta">
                        <LoanTypeTag type={call.loan_type} />
                        <span className="text-xs font-semibold num">{formatMoney(call.amount_due)}</span>
                        <span className="text-xs text-muted num">
                          · ครั้งที่ {call.attempt}/{call.max_attempts}
                        </span>
                      </div>

                      <CallTracker call={call} />

                      {call.summary && <p className="kanban-summary">{call.summary}</p>}

                      {call.stage === 'failed' && (
                        <AlertBanner
                          variant="error"
                          stacked
                          message={call.webhook_error || 'ส่งผลเข้า Webhook ไม่สำเร็จ'}
                          action={
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm btn-block"
                              disabled={retryingId === call.id}
                              onClick={() => handleRetry(call.id)}
                            >
                              {retryingId === call.id ? <Spinner /> : <RefreshIcon />}
                              {retryingId === call.id ? 'กำลังส่ง…' : 'ส่ง Webhook ใหม่'}
                            </button>
                          }
                        />
                      )}

                      <div className="kanban-footer">
                        <span>{call.payment_intent || '—'}</span>
                        <span className="num">{formatTime(call.started_at)}</span>
                      </div>
                    </article>
                  ))
                )}
              </div>
            );
          })}
        </section>
      )}
    </main>
  );
}
