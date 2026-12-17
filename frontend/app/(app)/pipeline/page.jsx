'use client';

import { useMemo, useState } from 'react';
import { useData } from '@/lib/store.jsx';
import { AlertIcon, RefreshIcon, SearchIcon } from '@/components/Icons.jsx';
import { CallTracker, LoanTypeTag } from '@/components/ui.jsx';
import { formatMoney, formatTime, initialOf } from '@/lib/format.js';
import { formatPhone } from '@/lib/phone.js';

const COLUMNS = [
  { key: 'retry_scheduled', title: 'รอโทรซ้ำครั้งที่ 2', sub: 'ไม่รับสายรอบแรก โทรซ้ำได้อีก 1 ครั้ง', tone: 'warn' },
  { key: 'dialing', title: 'กำลังโทร / ถอดเสียง', sub: 'AIS Voice Bot กำลังทำงาน', tone: '' },
  { key: 'wrong_person', title: 'ไม่ใช่เจ้าตัว (PDPA)', sub: 'วางสายสุภาพ ไม่เปิดเผยยอด', tone: '' },
  { key: 'failed', title: 'ส่ง Webhook ไม่สำเร็จ', sub: 'กดส่งใหม่เข้าระบบ InnoHome ได้', tone: 'fail' },
  { key: 'sent', title: 'เสร็จสมบูรณ์', sub: 'ส่งผล + สรุป + ไฟล์เสียงแล้ว', tone: 'ok' },
];

export default function PipelinePage() {
  const { calls, retryWebhook } = useData();
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [errMsg, setErrMsg] = useState('');

  async function handleRetry(callId) {
    setNotice('');
    setErrMsg('');
    try {
      await retryWebhook(callId);
      setNotice('ส่งผลเข้า Webhook บริษัทใหม่เรียบร้อยแล้ว');
      window.setTimeout(() => setNotice(''), 4000);
    } catch (err) {
      setErrMsg(err.message || 'ส่ง Webhook ใหม่ไม่สำเร็จ');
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
    <main className="main">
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
          />
        </div>
      </header>

      {notice && <div className="alert" role="status">{notice}</div>}
      {errMsg && <div className="alert alert-err" role="alert">{errMsg}</div>}

      <section className="kanban" aria-label="บอร์ดสถานะการโทร">
        {COLUMNS.map((col) => {
          const items = filtered.filter((c) => {
            if (col.key === 'dialing') return c.stage === 'dialing' || c.stage === 'queued' || c.stage === 'transcribed';
            return c.stage === col.key;
          });
          return (
            <div key={col.key} className={`kanban-col ${col.tone}`}>
              <div className="kanban-head">
                <div>
                  <h2>{col.title}</h2>
                  <span>{col.sub}</span>
                </div>
                <span className="kanban-count num">{items.length}</span>
              </div>

              {items.length === 0 ? (
                <p className="small muted center" style={{ padding: '24px 8px' }}>ไม่มีรายการ</p>
              ) : (
                items.map((call) => (
                  <article key={call.id} className="kanban-card">
                    <div className="kanban-card-head">
                      <span className="avatar avatar-sm">{initialOf(call.borrower_name)}</span>
                      <div className="kanban-card-title">
                        <strong>{call.borrower_name}</strong>
                        <span className="num">{call.contract_no} · {formatPhone(call.target_phone)}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                      <LoanTypeTag type={call.loan_type} />
                      <span className="small strong num">{formatMoney(call.amount_due)}</span>
                      <span className="small muted">· ครั้งที่ {call.attempt}/{call.max_attempts}</span>
                    </div>

                    <CallTracker call={call} />

                    {call.summary && <p className="kanban-summary">{call.summary}</p>}

                    {call.stage === 'failed' && (
                      <div style={{ background: 'var(--danger-bg)', color: '#7A1A12', padding: 10, borderRadius: 10, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                          <AlertIcon width={16} height={16} style={{ flexShrink: 0, marginTop: 2 }} />
                          <span>{call.webhook_error || 'ส่งผลเข้า Webhook ไม่สำเร็จ'}</span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-dark btn-sm"
                          onClick={() => handleRetry(call.id)}
                        >
                          <RefreshIcon /> ส่ง Webhook ใหม่
                        </button>
                      </div>
                    )}

                    <div className="small muted" style={{ display: 'flex', justifyContent: 'space-between' }}>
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
    </main>
  );
}
