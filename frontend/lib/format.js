export const MONTHLY_MINUTES = 150; // แพ็กเกจ Starter 150 นาที/เดือน (เหมาะกับ 40–60 สาย/เดือน · ~100 นาที/เดือน)

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;

export function bangkokDateString(date = new Date()) {
  return new Date(date.getTime() + BANGKOK_OFFSET_MS).toISOString().slice(0, 10);
}

export function isValidIsoDate(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function durationSec(call) {
  if (!call?.ended_at || !call?.started_at) return 0;
  return Math.max(0, Math.round((new Date(call.ended_at) - new Date(call.started_at)) / 1000));
}

export function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s} นาที`;
}

export function formatTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
}

export function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatLongToday() {
  return new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatMoney(amount) {
  const n = Number(amount || 0);
  return `${n.toLocaleString('th-TH')} บาท`;
}

export function daysUntilDue(dueDateStr, now = new Date()) {
  if (!isValidIsoDate(String(dueDateStr || ''))) return null;
  const [ty, tm, td] = bangkokDateString(now).split('-').map(Number);
  const [y, m, d] = String(dueDateStr).split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const dueUtc = Date.UTC(y, m - 1, d);
  return Math.round((dueUtc - todayUtc) / (24 * 60 * 60 * 1000));
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'สวัสดีตอนเช้า';
  if (h < 17) return 'สวัสดีตอนบ่าย';
  return 'สวัสดีตอนเย็น';
}

export function initialOf(name) {
  return (name || '?').replace(/^คุณ/, '').trim().charAt(0) || '?';
}

export function monthMinutesUsed(calls) {
  const ym = bangkokDateString().slice(0, 7);
  const seconds = (calls || [])
    .filter((c) => c.started_at && bangkokDateString(new Date(c.started_at)).slice(0, 7) === ym)
    .reduce((sum, c) => sum + durationSec(c), 0);
  return Math.ceil(seconds / 60);
}

export const STAGES = [
  ['dialing', 'โทรออก'],
  ['verified', 'ยืนยันตัวตน'],
  ['transcribed', 'ถอดเสียง/สรุป'],
  ['sent', 'ส่ง Webhook'],
];

export function stageIndex(call) {
  if (!call) return 0;
  if (call.stage === 'sent' || call.stage === 'failed') return 3;
  if (call.stage === 'transcribed') return 2;
  if (call.stage === 'wrong_person') return 1;
  if (call.stage === 'retry_scheduled') return 0;
  return 0;
}

export const CALL_STATUS_META = {
  answered: { label: 'รับสายและยืนยันตัวตนแล้ว', tone: 'ok' },
  retry_scheduled: { label: 'ไม่รับสาย · รอโทรซ้ำครั้งที่ 2', tone: 'warn' },
  no_answer: { label: 'ไม่รับสาย (ครบ 2 ครั้ง)', tone: 'warn' },
  wrong_person: { label: 'ไม่ใช่เจ้าตัว (วางสายตาม PDPA)', tone: 'neutral' },
  dialing: { label: 'กำลังโทรออก…', tone: 'busy' },
  queued: { label: 'รอคิวโทรออก', tone: 'neutral' },
};

export function speakThaiDemo(text, onEnd) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (onEnd) onEnd();
    return false;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'th-TH';
  utter.rate = 0.96;
  const voices = window.speechSynthesis.getVoices();
  const thVoice = voices.find((v) => v.lang?.toLowerCase().startsWith('th'));
  if (thVoice) utter.voice = thVoice;
  utter.onend = () => onEnd && onEnd();
  utter.onerror = () => onEnd && onEnd();
  window.speechSynthesis.speak(utter);
  return true;
}
