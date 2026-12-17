import { useId } from 'react';

export function BrandMark({ size = 40 }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" role="img">
      <defs>
        <linearGradient id={`ais-bg-${id}`} x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#14291E" />
          <stop offset="1" stopColor="#0C1712" />
        </linearGradient>
        <linearGradient id={`ais-lime-${id}`} x1="8" y1="8" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#B8F046" />
          <stop offset="0.55" stopColor="#7AC918" />
          <stop offset="1" stopColor="#2EA05F" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="12" fill={`url(#ais-bg-${id})`} />
      <rect x="1.5" y="1.5" width="37" height="37" rx="11.5" fill="none" stroke="#7AC918" strokeOpacity="0.45" />
      {/* บ้านอสังหาฯ + คลื่นเสียง AI Voice */}
      <path
        d="M9.5 20.5 20 11l10.5 9.5"
        fill="none"
        stroke={`url(#ais-lime-${id})`}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 21v8.5h12V21"
        fill="none"
        stroke="#E8F5EC"
        strokeOpacity="0.85"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="17.2" y1="25.5" x2="17.2" y2="22.5" stroke={`url(#ais-lime-${id})`} strokeWidth="2.1" strokeLinecap="round" />
      <line x1="20" y1="26.8" x2="20" y2="20.4" stroke={`url(#ais-lime-${id})`} strokeWidth="2.1" strokeLinecap="round" />
      <line x1="22.8" y1="25.5" x2="22.8" y2="22.5" stroke={`url(#ais-lime-${id})`} strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

export function Brand({ size = 40, sub = 'AIS AI Voice Bot · InnoHome', tone = 'light' }) {
  return (
    <span className={'brand brand-' + tone}>
      <BrandMark size={size} />
      <span className="brand-text">
        <span className="brand-name">InnoHome Voice</span>
        {sub && <span className="brand-sub">{sub}</span>}
      </span>
    </span>
  );
}

export function SoundWaves({ color = '#7AC918', opacity = 0.14, className = '' }) {
  return (
    <svg className={'veins ' + className} viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ opacity }}>
      <g fill="none" stroke={color} strokeLinecap="round">
        <path d="M-40 620 C 180 520, 340 690, 560 590 S 940 430, 1240 530" strokeWidth="2.2" />
        <path d="M-40 180 C 150 260, 310 110, 480 170 S 800 280, 1240 150" strokeWidth="1.4" />
        <path d="M-40 410 C 160 360, 360 460, 580 390 S 960 310, 1240 380" strokeWidth="1.1" />
        <circle cx="980" cy="210" r="140" strokeWidth="1" strokeOpacity="0.45" />
        <circle cx="980" cy="210" r="220" strokeWidth="0.8" strokeOpacity="0.28" />
      </g>
    </svg>
  );
}
