import { CALL_STATUS_META, STAGES, stageIndex } from '@/lib/format.js';
import { AlertIcon, CheckIcon, InboxIcon, XIcon } from './Icons.jsx';

export function StageBadge({ call }) {
  if (!call) return null;
  if (call.stage === 'failed') {
    return (
      <span className="stage-badge fail">
        <span className="dot" aria-hidden="true" />
        ส่ง Webhook ไม่สำเร็จ
      </span>
    );
  }
  if (call.stage === 'wrong_person') {
    return (
      <span className="stage-badge neutral">
        <span className="dot" aria-hidden="true" />
        ไม่ใช่เจ้าตัว (PDPA)
      </span>
    );
  }
  if (call.stage === 'retry_scheduled') {
    return (
      <span className="stage-badge busy">
        <span className="dot" aria-hidden="true" />
        รอโทรซ้ำครั้งที่ 2
      </span>
    );
  }
  if (call.stage === 'sent') {
    return (
      <span className="stage-badge ok">
        <span className="dot" aria-hidden="true" />
        ส่งผลเข้า Webhook แล้ว
      </span>
    );
  }
  const meta = CALL_STATUS_META[call.call_status] || { label: 'กำลังดำเนินการ', tone: 'busy' };
  return (
    <span className={`stage-badge ${meta.tone}`}>
      <span className="dot" aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function LoanTypeTag({ type }) {
  return (
    <span className={`tag ${type === 'ขายฝาก' ? 'tag-accent' : 'tag-info'}`}>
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
        const isDone = i < idx || (call?.stage === 'sent' && i <= 3);
        if (failed && i === 3) cls += ' fail';
        else if (wrong && i === 1) cls += ' fail';
        else if (isDone) cls += ' done';
        else if (i === idx) cls += ' current';
        return (
          <li key={key} className={cls}>
            <span className="tracker-dot" aria-hidden="true">
              {isDone ? <CheckIcon width={12} height={12} /> : i + 1}
            </span>
            <span className="tracker-label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function EmptyState({ icon, title, description, action, compact = false }) {
  return (
    <div className={`empty-state${compact ? ' empty-state-compact' : ''}`}>
      {!compact && <span className="empty-state-icon">{icon || <InboxIcon />}</span>}
      {title && <p className="empty-state-title">{title}</p>}
      {description && <p className="empty-state-desc">{description}</p>}
      {action && <div>{action}</div>}
    </div>
  );
}

export function AlertBanner({ variant = 'success', title, message, hint, action, onDismiss, stacked = false }) {
  if (!title && !message) return null;
  const isError = variant === 'error';
  const baseCls = variant === 'error' ? 'alert alert-error' : variant === 'warn' ? 'alert alert-warn' : variant === 'info' ? 'alert alert-info' : 'alert';
  const cls = stacked ? `${baseCls} alert-stacked` : baseCls;

  return (
    <div className={cls} role={isError ? 'alert' : 'status'}>
      <div className="alert-lead">
        <span className="alert-icon">
          {isError ? <AlertIcon width={18} height={18} /> : <CheckIcon width={18} height={18} />}
        </span>
        <div className="alert-copy">
          {title && <strong className="alert-title">{title}</strong>}
          {message && <span>{message}</span>}
          {hint && <span className="alert-hint">{hint}</span>}
        </div>
      </div>
      {(action || onDismiss) && (
        <div className="alert-actions">
          {action}
          {onDismiss && (
            <button
              type="button"
              className="btn btn-ghost btn-icon-sm"
              onClick={onDismiss}
              aria-label="ปิดข้อความแจ้งเตือน"
            >
              <XIcon />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function Skeleton({ width = '100%', height = 16, style }) {
  return (
    <span
      className="skeleton"
      aria-hidden="true"
      style={{ width, height, ...style }}
    />
  );
}

export function Spinner() {
  return <span className="spinner" aria-hidden="true" />;
}
