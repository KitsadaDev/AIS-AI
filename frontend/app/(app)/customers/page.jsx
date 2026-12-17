'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useData } from '@/lib/store.jsx';
import { useAuth } from '@/lib/auth.jsx';
import { PhoneIcon, SearchIcon, UploadIcon } from '@/components/Icons.jsx';
import { LoanTypeTag } from '@/components/ui.jsx';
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
  const { borrowers, campaign, botnoi, upsertBorrowers, deleteBorrower, simulateOutboundCall, placeBotnoiCall } = useData();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(createEmptyForm);
  const [message, setMessage] = useState('');
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    if (!modalOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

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
    setErrMsg('');
    setMessage('');
    try {
      const text = await file.text();
      const { rows, errors } = parseBorrowersCsv(text);
      if (rows.length) {
        await upsertBorrowers(rows);
        setMessage(`นำเข้ารายชื่อผู้กู้สำเร็จ ${rows.length} รายการ`);
      }
      if (errors.length) setErrMsg(errors.join(' · '));
    } catch (err) {
      setErrMsg(err.message || 'นำเข้าไฟล์ CSV ไม่สำเร็จ');
    }
  }

  async function handleSaveForm(e) {
    e.preventDefault();
    setErrMsg('');
    setMessage('');
    const phone = normalizePhone(form.phone);
    const amountDue = Number(form.amount_due || 0);
    if (!form.contract_no.trim() || !form.name.trim() || !phone || !form.due_date) {
      setErrMsg('กรุณากรอกเลขที่สัญญา ชื่อผู้กู้ เบอร์มือถือไทย และวันครบกำหนดให้ครบ');
      return;
    }
    if (!Number.isFinite(amountDue) || amountDue < 0) {
      setErrMsg('ยอดชำระต้องเป็นตัวเลขที่ไม่ติดลบ');
      return;
    }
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
      setErrMsg(err.message || 'บันทึกข้อมูลผู้กู้ไม่สำเร็จ');
    }
  }

  async function togglePaid(b) {
    setErrMsg('');
    try {
      await upsertBorrowers([
        { ...b, payment_status: b.payment_status === 'paid' ? 'unpaid' : 'paid' },
      ]);
    } catch (err) {
      setErrMsg(err.message || 'เปลี่ยนสถานะการชำระไม่สำเร็จ');
    }
  }

  async function handleDelete(id) {
    setErrMsg('');
    try {
      await deleteBorrower(id);
    } catch (err) {
      setErrMsg(err.message || 'ลบรายชื่อผู้กู้ไม่สำเร็จ');
    }
  }

  async function handleCallNow(b) {
    setErrMsg('');
    if (b.payment_status === 'paid') {
      setErrMsg('สัญญานี้ชำระแล้ว ระบบจะข้ามการโทรแจ้งเตือนอัตโนมัติ');
      return;
    }
    if (!isDemoSession && botnoi?.agentId) {
      try {
        await placeBotnoiCall(b);
        router.push('/dashboard');
        return;
      } catch (err) {
        setErrMsg(err.message || 'ไม่สามารถสั่งโทรออกผ่าน Botnoi ได้');
        return;
      }
    }
    simulateOutboundCall(b, 'answered');
    router.push('/dashboard');
  }

  return (
    <main className="main">
      <header className="page-header">
        <div className="page-title">
          <span className="eyebrow">พอร์ตสินเชื่อขายฝาก & จำนองอสังหาริมทรัพย์</span>
          <h1>รายชื่อผู้กู้ & กำหนดชำระค่างวด</h1>
        </div>
        <div className="actions">
          <button type="button" className="btn btn-outline btn-sm" onClick={downloadTemplate}>
            ดาวน์โหลด CSV Template
          </button>
          <button
            type="button"
            className="btn btn-brand btn-sm"
            onClick={() => {
              setForm(createEmptyForm());
              setModalOpen(true);
            }}
          >
            + เพิ่มผู้กู้ใหม่
          </button>
        </div>
      </header>

      {message && <div className="alert" role="status">{message}</div>}
      {errMsg && <div className="alert alert-err" role="alert">{errMsg}</div>}

      {/* CSV Upload Zone */}
      <section className="dropzone">
        <span className="drop-icon"><UploadIcon /></span>
        <div style={{ flex: '1 1 260px' }}>
          <strong>นำเข้ารายชื่อผู้กู้จากระบบสินเชื่อด้วยไฟล์ CSV</strong>
          <p className="small muted" style={{ marginTop: 2 }}>
            รองรับคอลัมน์ contract_no, name, phone, loan_type (ขายฝาก/จำนอง), amount_due, due_date, payment_status และ is_pilot (กลุ่มทดลอง 5–10 ราย)
          </p>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          style={{ display: 'none' }}
          onChange={(e) => {
            handleCsvFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button type="button" className="btn btn-outline btn-sm" onClick={() => fileRef.current?.click()}>
          เลือกไฟล์ CSV
        </button>
      </section>

      <section className="card">
        <div className="toolbar">
          <div className="pills">
            <button type="button" className={'pill' + (tab === 'all' ? ' active' : '')} onClick={() => setTab('all')}>
              ทั้งหมด <span className="count">{borrowers.length}</span>
            </button>
            <button type="button" className={'pill' + (tab === 'eligible' ? ' active' : '')} onClick={() => setTab('eligible')}>
              ครบงวดใน {campaign.daysBeforeDue} วัน (ยังไม่ชำระ) <span className="count">{eligible3Days.length}</span>
            </button>
            <button type="button" className={'pill' + (tab === 'pilot' ? ' active' : '')} onClick={() => setTab('pilot')}>
              กลุ่มทดลอง Pilot <span className="count">{borrowers.filter((b) => b.is_pilot).length}</span>
            </button>
            <button type="button" className={'pill' + (tab === 'paid' ? ' active' : '')} onClick={() => setTab('paid')}>
              ชำระแล้ว <span className="count">{borrowers.filter((b) => b.payment_status === 'paid').length}</span>
            </button>
          </div>
          <div className="search">
            <SearchIcon />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาชื่อผู้กู้ สัญญา หรือทรัพย์สิน…"
            />
          </div>
        </div>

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
                <th style={{ textAlign: 'right' }}>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty">
                    ไม่พบรายชื่อผู้กู้ที่ตรงกับคำค้นหาหรือเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                filtered.map((b) => {
                  const diff = daysUntilDue(b.due_date);
                  return (
                    <tr key={b.id}>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                          <strong>{b.name}</strong>
                          <span className="small muted num">
                            {b.contract_no} {b.property_ref ? `· ${b.property_ref}` : ''}
                          </span>
                          {b.is_pilot && <span className="tag tag-pilot" style={{ alignSelf: 'flex-start' }}>กลุ่มทดลอง Pilot</span>}
                        </div>
                      </td>
                      <td className="num">{formatPhone(b.phone)}</td>
                      <td><LoanTypeTag type={b.loan_type} /></td>
                      <td className="num strong">{formatMoney(b.amount_due)}</td>
                      <td>
                        <div className="num">{formatDate(b.due_date)}</div>
                        {diff !== null && (
                          <span className="small muted">
                            {diff === 0 ? 'ครบกำหนดวันนี้' : diff > 0 ? `อีก ${diff} วัน` : `เกินกำหนด ${Math.abs(diff)} วัน`}
                          </span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`tag ${b.payment_status === 'paid' ? 'tag-paid' : 'tag-unpaid'}`}
                          style={{ border: 'none', cursor: 'pointer' }}
                          onClick={() => togglePaid(b)}
                          title="คลิกเพื่อสลับสถานะชำระแล้ว/ยังไม่ชำระ"
                        >
                          {b.payment_status === 'paid' ? 'ชำระแล้ว (ข้ามการโทร)' : 'ยังไม่ชำระ'}
                        </button>
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-dark btn-sm"
                            disabled={b.payment_status === 'paid'}
                            onClick={() => handleCallNow(b)}
                          >
                            <PhoneIcon width={14} height={14} /> โทรเตือน
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handleDelete(b.id)}
                          >
                            ลบ
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-borrower-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <form className="card modal" onSubmit={handleSaveForm}>
            <h2 id="add-borrower-title">เพิ่มรายชื่อผู้กู้ & สัญญา</h2>
            <div className="row-2">
              <label className="input-group">
                เลขที่สัญญา *
                <input value={form.contract_no} onChange={(e) => setForm({ ...form, contract_no: e.target.value })} placeholder="IH-2569-0190" required />
              </label>
              <label className="input-group">
                ประเภทสินเชื่อ
                <select value={form.loan_type} onChange={(e) => setForm({ ...form, loan_type: e.target.value })}>
                  <option value="ขายฝาก">สินเชื่อขายฝาก</option>
                  <option value="จำนอง">สินเชื่อจำนอง</option>
                </select>
              </label>
            </div>
            <div className="row-2">
              <label className="input-group">
                ชื่อ-นามสกุลผู้กู้ *
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="คุณสมชาย ใจดี" required />
              </label>
              <label className="input-group">
                เบอร์มือถือไทย *
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="081-234-5678" required />
              </label>
            </div>
            <div className="row-2">
              <label className="input-group">
                ยอดชำระ (บาท) *
                <input type="number" value={form.amount_due} onChange={(e) => setForm({ ...form, amount_due: e.target.value })} placeholder="25000" required />
              </label>
              <label className="input-group">
                วันครบกำหนดชำระ *
                <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} required />
              </label>
            </div>
            <label className="input-group">
              ทรัพย์สินอ้างอิง (ใช้ภายใน ไม่เปิดเผยในสายหากยังไม่ยืนยันตัวตน)
              <input value={form.property_ref} onChange={(e) => setForm({ ...form, property_ref: e.target.value })} placeholder="บ้านเดี่ยว รามอินทรา / คอนโด สุขุมวิท" />
            </label>
            <label className="switch-row">
              <span>จัดอยู่ในกลุ่มทดลอง (Pilot 5–10 ราย)</span>
              <span className="switch">
                <input type="checkbox" checked={form.is_pilot} onChange={(e) => setForm({ ...form, is_pilot: e.target.checked })} />
                <span />
              </span>
            </label>
            <div className="modal-actions">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setModalOpen(false)}>ยกเลิก</button>
              <button type="submit" className="btn btn-brand btn-sm">บันทึกข้อมูล</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
