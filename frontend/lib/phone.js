export function normalizePhone(raw) {
  if (!raw) return '';
  const digits = String(raw).replace(/[^\d+]/g, '');
  if (/^\+66\d{8,9}$/.test(digits)) return digits;
  const clean = digits.replace(/\D/g, '');
  if (/^66\d{8,9}$/.test(clean)) return `+${clean}`;
  if (/^0\d{8,9}$/.test(clean)) return `+66${clean.slice(1)}`;
  return '';
}

export function formatPhone(phone) {
  const n = normalizePhone(phone);
  if (!n) return phone || '';
  const local = `0${n.slice(3)}`;
  if (local.length === 10) return `${local.slice(0, 3)}-${local.slice(3, 6)}-${local.slice(6)}`;
  if (local.length === 9) return `${local.slice(0, 2)}-${local.slice(2, 5)}-${local.slice(5)}`;
  return local;
}
