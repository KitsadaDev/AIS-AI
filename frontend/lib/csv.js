import { normalizePhone } from './phone.js';

export function parseBorrowersCsv(text) {
  const lines = String(text || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return { rows: [], errors: ['ไฟล์ CSV ต้องมีหัวตารางและอย่างน้อย 1 รายการ'] };

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const idx = (key) => headers.indexOf(key);

  const rows = [];
  const errors = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const contract_no = cols[idx('contract_no')] || `IH-2569-CSV${i}`;
    const name = cols[idx('name')] || '';
    const phone = normalizePhone(cols[idx('phone')] || '');
    const loan_type = cols[idx('loan_type')] === 'จำนอง' ? 'จำนอง' : 'ขายฝาก';
    const property_ref = cols[idx('property_ref')] || '';
    const amount_due = Number(cols[idx('amount_due')] || 0);
    const due_date = cols[idx('due_date')] || '';
    const payment_status = cols[idx('payment_status')] === 'paid' ? 'paid' : 'unpaid';
    const is_pilot = String(cols[idx('is_pilot')] || '').toLowerCase() === 'true';
    const note = cols[idx('note')] || '';

    if (!name || !phone || !due_date) {
      errors.push(`แถวที่ ${i + 1}: ข้อมูลไม่ครบหรือไม่ใช่เบอร์ไทย (${name || 'ไม่มีชื่อ'})`);
      continue;
    }

    rows.push({
      contract_no,
      name,
      phone,
      loan_type,
      property_ref,
      amount_due,
      due_date,
      payment_status,
      is_pilot,
      note,
    });
  }

  return { rows, errors };
}

export function buildBorrowersTemplateCsv() {
  const todayPlus3 = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return [
    'contract_no,name,phone,loan_type,property_ref,amount_due,due_date,payment_status,is_pilot,note',
    `IH-2569-0201,คุณธนกร สมบูรณ์,081-234-5678,ขายฝาก,บ้านเดี่ยว รามอินทรา,25000,${todayPlus3},unpaid,true,กลุ่มทดลอง Pilot`,
    `IH-2569-0202,คุณศิริพร เมฆา,089-876-5432,จำนอง,คอนโด อ่อนนุช,16500,${todayPlus3},unpaid,true,กลุ่มทดลอง Pilot`,
  ].join('\n');
}
