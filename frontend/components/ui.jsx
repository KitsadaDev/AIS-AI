import { CALL_STATUS_META, STAGES, stageIndex } from '@/lib/format.js';

export function StageBadge({ call }) {
  if (!call) return null;
  if (call.stage === 'failed') {
    return (
      <span className="stage-badge fail">
        <span className="dot" />ส่ง Webhook ไม่สำเร็จ
      </span>
    );
  }
  if (call.stage === 'wrong_person') {
    return (
      <span className="stage-badge neutral">
        <span className="dot" />ไม่ใช่เจ้าตัว (PDPA)
      </span>
    );
  }
  if (call.stage === 'retry_scheduled') {
    return (
      <span className="stage-badge busy">
        <span className="dot" />รอโทรซ้ำครั้งที่ 2
      </span>
    );
  }
  if (call.stage === 'sent') {
    return (
      <span className="stage-badge ok">
        <span className="dot" />ส่งผลเข้า Webhook แล้ว
      </span>
    );
  }
  const meta = CALL_STATUS_META[call.call_status] || { label: 'กำลังดำเนินการ', tone: 'busy' };
  return (
    <span className={`stage-badge ${meta.tone}`}>
      <span className="dot" />{meta.label}
    </span>
  );
}

export function LoanTypeTag({ type }) {
  return (
    <span className={`tag ${type === 'ขายฝาก' ? 'tag-old' : 'tag-new'}`}>
      สินเชื่อ{type || 'ขายฝาก'}
    </span>
  );
}

export function CallTracker({ call }) {
  const idx = stageIndex(call);
  const failed = call?.stage === 'failed';
  const wrong = call?.stage === 'wrong_person';

  return (
    <ol className="tracker" aria-label="ความคืบหน้าสายโทรออก">
      {STAGES.map(([key, label], i) => {
        let cls = 'tracker-step';
        if (failed && i === 3) cls += ' fail';
        else if (wrong && i === 1) cls += ' fail';
        else if (i < idx || (call?.stage === 'sent' && i <= 3)) cls += ' done';
        else if (i === idx) cls += ' current';
        return (
          <li key={key} className={cls}>
            <span className="tracker-dot">{i < idx || (call?.stage === 'sent' && i <= 3) ? '✓' : i + 1}</span>
            <span className="tracker-label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
