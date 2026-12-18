export function BrandMark({ size = 36 }) {
  return (
    <span className="brand-mark">
      <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
        <rect x="0" y="0" width="36" height="36" rx="9" fill="var(--accent)" />
        <path
          d="M8.5 18.2 18 10l9.5 8.2"
          fill="none"
          stroke="var(--text-inverse)"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12.5 18.8v7.7h11v-7.7"
          fill="none"
          stroke="var(--text-inverse)"
          strokeOpacity="0.82"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line x1="15.5" y1="23.2" x2="15.5" y2="20.4" stroke="var(--text-inverse)" strokeWidth="2" strokeLinecap="round" />
        <line x1="18" y1="24.2" x2="18" y2="18.6" stroke="var(--text-inverse)" strokeWidth="2" strokeLinecap="round" />
        <line x1="20.5" y1="23.2" x2="20.5" y2="20.4" stroke="var(--text-inverse)" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function Brand({ size = 36, sub = 'AIS AI Voice Bot · InnoHome', tone = 'light' }) {
  return (
    <span className={`brand${tone === 'dark' ? ' brand-dark' : ''}`}>
      <BrandMark size={size} />
      <span className="brand-text">
        <span className="brand-name">InnoHome Voice</span>
        {sub && <span className="brand-sub">{sub}</span>}
      </span>
    </span>
  );
}
