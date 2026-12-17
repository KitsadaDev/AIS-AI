import { normalizePhone } from './phone.js';
import { bangkokDateString, isValidIsoDate } from './format.js';

export function parseCsvLine(line) {
  const cols = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cols.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cols.push(current.trim());
  return cols;
}

export function parseBorrowersCsv(text) {
  const lines = String(text || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return { rows: [], errors: ['ไฟล์ CSV ต้องมีหัวตารางและอย่างน้อย 1 รายการ'] };

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (key) => headers.indexOf(key);
  const col = (cols, key) => {
    const pos = idx(key);
    return pos >= 0 ? cols[pos] ?? '' : '';
  };

  const rows = [];
  const errors = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const contract_no = col(cols, 'contract_no') || `IH-2569-CSV${i}`;
    const name = col(cols, 'name');
    const phone = normalizePhone(col(cols, 'phone'));
    const loan_type = col(cols, 'loan_type') === 'จำนอง' ? 'จำนอง' : 'ขายฝาก';
    const property_ref = col(cols, 'property_ref');
    const rawAmount = col(cols, 'amount_due').replace(/,/g, '');
    const amount_due = rawAmount === '' ? 0 : Number(rawAmount);
    const due_date = col(cols, 'due_date');
    const payment_status = col(cols, 'payment_status') === 'paid' ? 'paid' : 'unpaid';
    const is_pilot = col(cols, 'is_pilot').toLowerCase() === 'true';
    const note = col(cols, 'note');

    if (!name || !phone || !due_date) {
      errors.push(`แถวที่ ${i + 1}: ข้อมูลไม่ครบหรือไม่ใช่เบอร์ไทย (${name || 'ไม่มีชื่อ'})`);
      continue;
    }
    if (!isValidIsoDate(due_date)) {
      errors.push(`แถวที่ ${i + 1}: วันครบกำหนด "${due_date}" ไม่ใช่รูปแบบ YYYY-MM-DD (${name})`);
      continue;
    }
    if (!Number.isFinite(amount_due) || amount_due < 0) {
      errors.push(`แถวที่ ${i + 1}: ยอดชำระ "${col(cols, 'amount_due')}" ไม่ถูกต้อง (${name})`);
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
  const todayPlus3 = bangkokDateString(new Date(Date.now() + 3 * 24 * 60 * 60 * 1000));
  return [
    'contract_no,name,phone,loan_type,property_ref,amount_due,due_date,payment_status,is_pilot,note',
    `IH-2569-0201,คุณธนกร สมบูรณ์,081-234-5678,ขายฝาก,บ้านเดี่ยว รามอินทรา,25000,${todayPlus3},unpaid,true,กลุ่มทดลอง Pilot`,
    `IH-2569-0202,คุณศิริพร เมฆา,089-876-5432,จำนอง,คอนโด อ่อนนุช,16500,${todayPlus3},unpaid,true,กลุ่มทดลอง Pilot`,
  ].join('\n');
}
