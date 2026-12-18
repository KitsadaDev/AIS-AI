'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useData } from '@/lib/store.jsx';
import { useAuth } from '@/lib/auth.jsx';
import {
  DownloadIcon,
  PhoneIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
  UploadIcon,
  XIcon,
} from '@/components/Icons.jsx';
import {
  AlertBanner,
  EmptyState,
  LoanTypeTag,
  Skeleton,
  Spinner,
} from '@/components/ui.jsx';
import { buildBorrowersTemplateCsv, parseBorrowersCsv } from '@/lib/csv.js';
import { bangkokDateString, daysUntilDue, formatDate, formatMoney } from '@/lib/format.js';
import { formatPhone, normalizePhone } from '@/lib/phone.js';

function createEmptyForm() {
  return {
    contract_no: '',
    name: '',
    phone: '',
    loan_type: 'ขายฝาก',
    property_ref: '',
    amount_due: '',
    due_date: bangkokDateString(new Date(Date.now() + 3 * 86400000)),
    payment_status: 'unpaid',
    is_pilot: true,
    note: '',
  };
}

export default function BorrowersPage() {
  const router = useRouter();
  const fileRef = useRef(null);
  const { isDemoSession } = useAuth();
  const {
    borrowers,
    campaign,
    botnoi,
    loading,
    upsertBorrowers,
    deleteBorrower,
    simulateOutboundCall,
    placeBotnoiCall,
  } = useData();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(createEmptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [callingId, setCallingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState('');
  const [errState, setErrState] = useState(null);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, saving]);

  const eligible3Days = useMemo(
    () =>
      borrowers.filter((b) => {
        const diff = daysUntilDue(b.due_date);
        return b.payment_status === 'unpaid' && diff !== null && diff >= 0 && diff <= (campaign.daysBeforeDue ?? 3);
      }),
    [borrowers, campaign.daysBeforeDue],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return borrowers.filter((b) => {
      if (tab === 'eligible') {
        const diff = daysUntilDue(b.due_date);
        if (b.payment_status !== 'unpaid' || diff === null || diff < 0 || diff > (campaign.daysBeforeDue ?? 3)) {
          return false;
        }
      }
      if (tab === 'pilot' && !b.is_pilot) return false;
      if (tab === 'paid' && b.payment_status !== 'paid') return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.contract_no.toLowerCase().includes(q) ||
        b.phone.includes(q) ||
        (b.property_ref || '').toLowerCase().includes(q)
      );
    });
  }, [borrowers, tab, query, campaign.daysBeforeDue]);

  function openAddModal() {
    setForm(createEmptyForm());
    setFormError('');
    setModalOpen(true);
  }

  function downloadTemplate() {
    const csv = buildBorrowersTemplateCsv();
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'innohome-borrowers-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCsvFile(file) {
    if (!file) return;
    setErrState(null);
    setMessage('');
    try {
      const text = await file.text();
      const { rows, errors } = parseBorrowersCsv(text);
      if (rows.length) {
        await upsertBorrowers(rows);
        setMessage(`นำเข้ารายชื่อผู้กู้สำเร็จ ${rows.length} รายการ`);
      }
      if (errors.length) {
        setErrState({
          message: errors.join(' · '),
          hint: 'ดาวน์โหลดไฟล์ CSV Template ด้านบนเพื่อตรวจสอบชื่อคอลัมน์และรูปแบบวันที่ (YYYY-MM-DD)',
        });
      }
    } catch (err) {
      setErrState({
        message: err.message || 'นำเข้าไฟล์ CSV ไม่สำเร็จ',
        hint: 'ตรวจสอบว่าไฟล์เข้ารหัสแบบ UTF-8 และมีคอลัมน์ตาม CSV Template',
      });
    }
  }

  async function handleSaveForm(e) {
    e.preventDefault();
    setFormError('');
    setMessage('');
    const phone = normalizePhone(form.phone);
    const amountDue = Number(form.amount_due || 0);
    if (!form.contract_no.trim() || !form.name.trim() || !phone || !form.due_date) {
      setFormError('กรุณากรอกเลขที่สัญญา ชื่อผู้กู้ เบอร์มือถือไทย (เช่น 081-234-5678) และวันครบกำหนดให้ครบ');
      return;
    }
    if (!Number.isFinite(amountDue) || amountDue < 0) {
      setFormError('ยอดชำระต้องเป็นตัวเลขที่ไม่ติดลบ');
      return;
    }
    setSaving(true);
    try {
      await upsertBorrowers([
        {
          ...form,
          contract_no: form.contract_no.trim(),
          name: form.name.trim(),
          phone,
          amount_due: amountDue,
        },
      ]);
      setModalOpen(false);
      setForm(createEmptyForm());
      setMessage('บันทึกข้อมูลผู้กู้เรียบร้อยแล้ว');
    } catch (err) {
      setFormError(err.message || 'บันทึกข้อมูลผู้กู้ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSaving(false);
    }
  }

  async function togglePaid(b) {
    setErrState(null);
    try {
      await upsertBorrowers([
        { ...b, payment_status: b.payment_status === 'paid' ? 'unpaid' : 'paid' },
      ]);
    } catch (err) {
      setErrState({
        message: err.message || 'เปลี่ยนสถานะการชำระไม่สำเร็จ',
        hint: 'ตรวจสอบการเชื่อมต่อแล้วลองคลิกสลับสถานะอีกครั้ง',
      });
    }
  }

  async function handleDelete(id) {
    setErrState(null);
    setDeletingId(id);
    try {
      await deleteBorrower(id);
      setMessage('ลบรายชื่อผู้กู้ออกจากรายการแล้ว');
    } catch (err) {
      setErrState({
        message: err.message || 'ลบรายชื่อผู้กู้ไม่สำเร็จ',
        hint: 'ลองรีเฟรชหน้าแล้วดำเนินการใหม่อีกครั้ง',
      });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleCallNow(b) {
    setErrState(null);
    if (b.payment_status === 'paid') {
      setErrState({
        message: 'สัญญานี้ชำระแล้ว ระบบจะข้ามการโทรแจ้งเตือนอัตโนมัติ',
        hint: 'หากต้องการทดสอบโทร กรุณาคลิกเปลี่ยนสถานะเป็น "ยังไม่ชำระ" ก่อน',
      });
      return;
    }
    if (!isDemoSession && botnoi?.agentId) {
      setCallingId(b.id);
      try {
        await placeBotnoiCall(b);
        router.push('/dashboard');
        return;
      } catch (err) {
        setErrState({
          message: err.message || 'ไม่สามารถสั่งโทรออกผ่าน Botnoi ได้',
          hint: 'ตรวจสอบ Agent ID และสถานะการเชื่อมต่อ Botnoi ในหน้าตั้งค่า Webhook & PDPA',
          linkHref: '/settings',
          linkLabel: 'ไปหน้าตั้งค่า Botnoi',
        });
        setCallingId(null);
        return;
      }
    }
    simulateOutboundCall(b, 'answered');
    router.push('/dashboard');
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleCsvFile(file);
  }

  return (
    <main id="main-content" className="main">
      <header className="page-header">
        <div className="page-title">
          <span className="eyebrow">พอร์ตสินเชื่อขายฝาก & จำนองอสังหาริมทรัพย์</span>
          <h1>รายชื่อผู้กู้ & กำหนดชำระค่างวด</h1>
        </div>
        <div className="actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={downloadTemplate}>
            <DownloadIcon /> ดาวน์โหลด CSV Template
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={openAddModal}>
            <PlusIcon /> เพิ่มผู้กู้ใหม่
          </button>
        </div>
      </header>

      {message && <AlertBanner variant="success" message={message} onDismiss={() => setMessage('')} />}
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

      {/* CSV Upload Zone */}
      <section
        className="dropzone"
        style={dragging ? { borderColor: 'var(--accent)', background: 'var(--accent-soft)' } : undefined}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        aria-label="นำเข้าไฟล์ CSV รายชื่อผู้กู้"
      >
        <span className="drop-icon">
          <UploadIcon />
        </span>
        <div className="drop-copy">
          <strong className="text-sm font-semibold">นำเข้ารายชื่อผู้กู้ด้วยไฟล์ CSV (ลากวางหรือเลือกไฟล์)</strong>
          <p className="text-xs text-muted">
            รองรับคอลัมน์ contract_no, name, phone, loan_type (ขายฝาก/จำนอง), amount_due, due_date, payment_status และ is_pilot
          </p>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(e) => {
            handleCsvFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileRef.current?.click()}>
          เลือกไฟล์ CSV
        </button>
      </section>

      <section className="card">
        <div className="toolbar">
          <div className="pills" role="tablist" aria-label="กรองรายชื่อผู้กู้">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'all'}
              className={'pill' + (tab === 'all' ? ' active' : '')}
              onClick={() => setTab('all')}
            >
              ทั้งหมด <span className="count num">{borrowers.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'eligible'}
              className={'pill' + (tab === 'eligible' ? ' active' : '')}
              onClick={() => setTab('eligible')}
            >
              ครบงวดใน {campaign.daysBeforeDue} วัน <span className="count num">{eligible3Days.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'pilot'}
              className={'pill' + (tab === 'pilot' ? ' active' : '')}
              onClick={() => setTab('pilot')}
            >
              กลุ่ม Pilot <span className="count num">{borrowers.filter((b) => b.is_pilot).length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'paid'}
              className={'pill' + (tab === 'paid' ? ' active' : '')}
              onClick={() => setTab('paid')}
            >
              ชำระแล้ว <span className="count num">{borrowers.filter((b) => b.payment_status === 'paid').length}</span>
            </button>
          </div>

          <div className="search">
            <SearchIcon />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาชื่อผู้กู้ สัญญา หรือทรัพย์สิน…"
              aria-label="ค้นหารายชื่อผู้กู้"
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
        </div>

        {loading ? (
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} height={48} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="ไม่พบรายชื่อผู้กู้ที่ตรงกับเงื่อนไข"
            description={
              query || tab !== 'all'
                ? 'ลองล้างคำค้นหาหรือสลับกลับไปดูรายชื่อทั้งหมด'
                : 'ยังไม่มีรายชื่อผู้กู้ในระบบ กดเพิ่มผู้กู้ใหม่หรือนำเข้าจากไฟล์ CSV ได้ทันที'
            }
            action={
              query || tab !== 'all' ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setQuery('');
                    setTab('all');
                  }}
                >
                  ล้างตัวกรองทั้งหมด
                </button>
              ) : (
                <button type="button" className="btn btn-secondary btn-sm" onClick={openAddModal}>
                  <PlusIcon /> เพิ่มผู้กู้รายแรก
                </button>
              )
            }
          />
        ) : (
          <div className="scroll-x">
            <table className="table">
              <thead>
                <tr>
                  <th>ผู้กู้ / เลขที่สัญญา</th>
                  <th>เบอร์มือถือ</th>
                  <th>ประเภทสินเชื่อ</th>
                  <th>ยอดชำระ</th>
                  <th>วันครบกำหนด</th>
                  <th>สถานะชำระ</th>
                  <th className="table-col-right">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => {
                  const diff = daysUntilDue(b.due_date);
                  const isPaid = b.payment_status === 'paid';
                  return (
                    <tr key={b.id}>
                      <td>
                        <div className="table-cell-stack">
                          <span className="font-semibold">{b.name}</span>
                          <span className="text-xs text-muted num">
                            {b.contract_no} {b.property_ref ? `· ${b.property_ref}` : ''}
                          </span>
                          {b.is_pilot && (
                            <span className="tag tag-accent" style={{ alignSelf: 'flex-start' }}>
                              กลุ่มทดลอง Pilot
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="num">{formatPhone(b.phone)}</td>
                      <td>
                        <LoanTypeTag type={b.loan_type} />
                      </td>
                      <td className="num font-semibold">{formatMoney(b.amount_due)}</td>
                      <td>
                        <div className="num">{formatDate(b.due_date)}</div>
                        {diff !== null && (
                          <span className="text-xs text-muted">
                            {diff === 0
                              ? 'ครบกำหนดวันนี้'
                              : diff > 0
                                ? `อีก ${diff} วัน`
                                : `เกินกำหนด ${Math.abs(diff)} วัน`}
                          </span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`tag tag-btn ${isPaid ? 'tag-paid' : 'tag-unpaid'}`}
                          onClick={() => togglePaid(b)}
                          aria-label={`เปลี่ยนสถานะชำระของ ${b.name} (ปัจจุบัน: ${isPaid ? 'ชำระแล้ว' : 'ยังไม่ชำระ'})`}
                          title="คลิกเพื่อสลับสถานะชำระแล้ว/ยังไม่ชำระ"
                        >
                          {isPaid ? 'ชำระแล้ว (ข้ามโทร)' : 'ยังไม่ชำระ'}
                        </button>
                      </td>
                      <td className="table-col-right" style={{ whiteSpace: 'nowrap' }}>
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={isPaid || callingId === b.id}
                            onClick={() => handleCallNow(b)}
                          >
                            {callingId === b.id ? <Spinner /> : <PhoneIcon width={14} height={14} />}
                            {callingId === b.id ? 'กำลังโทร…' : 'โทรเตือน'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost-danger btn-icon-sm"
                            disabled={deletingId === b.id}
                            onClick={() => handleDelete(b.id)}
                            aria-label={`ลบรายชื่อ ${b.name}`}
                            title="ลบรายชื่อผู้กู้"
                          >
                            {deletingId === b.id ? <Spinner /> : <TrashIcon />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-borrower-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setModalOpen(false);
          }}
        >
          <form className="card modal fade-in" onSubmit={handleSaveForm} noValidate>
            <div className="modal-header">
              <h2 id="add-borrower-title">เพิ่มรายชื่อผู้กู้ & สัญญา</h2>
              <button
                type="button"
                className="btn btn-ghost btn-icon-sm"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                aria-label="ปิดหน้าต่าง"
              >
                <XIcon />
              </button>
            </div>

            {formError && <AlertBanner variant="error" message={formError} />}

            <div className="row-2">
              <label className="input-group">
                เลขที่สัญญา *
                <input
                  value={form.contract_no}
                  onChange={(e) => setForm({ ...form, contract_no: e.target.value })}
                  placeholder="IH-2569-0190"
                  required
                  disabled={saving}
                />
              </label>
              <label className="input-group">
                ประเภทสินเชื่อ
                <select
                  value={form.loan_type}
                  onChange={(e) => setForm({ ...form, loan_type: e.target.value })}
                  disabled={saving}
                >
                  <option value="ขายฝาก">สินเชื่อขายฝาก</option>
                  <option value="จำนอง">สินเชื่อจำนอง</option>
                </select>
              </label>
            </div>

            <div className="row-2">
              <label className="input-group">
                ชื่อ-นามสกุลผู้กู้ *
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="คุณสมชาย ใจดี"
                  required
                  disabled={saving}
                />
              </label>
              <label className="input-group">
                เบอร์มือถือไทย *
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="081-234-5678"
                  required
                  disabled={saving}
                />
              </label>
            </div>

            <div className="row-2">
              <label className="input-group">
                ยอดชำระ (บาท) *
                <input
                  type="number"
                  min={0}
                  value={form.amount_due}
                  onChange={(e) => setForm({ ...form, amount_due: e.target.value })}
                  placeholder="25000"
                  required
                  disabled={saving}
                />
              </label>
              <label className="input-group">
                วันครบกำหนดชำระ *
                <input
                  type="date"
                  value={form.due_date}
                  onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                  required
                  disabled={saving}
                />
              </label>
            </div>

            <label className="input-group">
              <span>ทรัพย์สินอ้างอิง</span>
              <span className="input-hint">ใช้ภายในเท่านั้น บอทจะไม่เปิดเผยข้อมูลหากยังไม่ยืนยันตัวตน</span>
              <input
                value={form.property_ref}
                onChange={(e) => setForm({ ...form, property_ref: e.target.value })}
                placeholder="บ้านเดี่ยว รามอินทรา / คอนโด สุขุมวิท"
                disabled={saving}
              />
            </label>

            <label className="switch-row">
              <span>จัดอยู่ในกลุ่มทดลอง (Pilot 5–10 ราย)</span>
              <span className="switch">
                <input
                  type="checkbox"
                  checked={form.is_pilot}
                  onChange={(e) => setForm({ ...form, is_pilot: e.target.checked })}
                  disabled={saving}
                />
                <span />
              </span>
            </label>

            <div className="modal-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)} disabled={saving}>
                ยกเลิก
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving && <Spinner />}
                {saving ? 'กำลังบันทึก…' : 'บันทึกข้อมูล'}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
