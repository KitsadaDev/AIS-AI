'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

/**
 * SpotlightCard (inspired by 21st.dev Spotlight Card)
 * Subtle mouse-tracking radial glow + crisp hover border without visual clutter.
 */
export function SpotlightCard({
  as: Component = 'div',
  className = '',
  tone = 'light',
  style,
  children,
  ...props
}) {
  const ref = useRef(null);

  function handleMouseMove(e) {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    el.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  }

  return (
    <Component
      ref={ref}
      onMouseMove={handleMouseMove}
      className={`spotlight-card spotlight-${tone} ${className}`.trim()}
      style={style}
      {...props}
    >
      {children}
    </Component>
  );
}

/**
 * NumberTicker (inspired by 21st.dev / Magic UI Number Ticker)
 * Smooth ease-out numerical counter for KPI cards and live quotas.
 */
export function NumberTicker({ value, duration = 550, suffix = '', formatLocale = 'th-TH', animateOnMount = false }) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(animateOnMount ? 0 : target);
  const prevRef = useRef(animateOnMount ? 0 : target);

  useEffect(() => {
    const start = prevRef.current;
    prevRef.current = target;
    if (start === target) return undefined;

    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(target);
      return undefined;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(start + (target - start) * eased);
      setDisplay(current);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);

  return (
    <span className="num">
      {formatLocale ? display.toLocaleString(formatLocale) : display}
      {suffix}
    </span>
  );
}

/**
 * VoiceWaveform (inspired by 21st.dev ElevenLabs / Voice Audio Visualizer)
 * Minimalist animated sound bars that respond to active voice playback.
 */
const BAR_WEIGHTS = [0.35, 0.72, 0.52, 0.95, 0.64, 0.88, 0.42, 0.78, 0.58, 0.92, 0.48, 0.68, 0.36, 0.74];

export function VoiceWaveform({ active = false, tone = 'light', bars = 12, className = '' }) {
  const weights = BAR_WEIGHTS.slice(0, bars);
  return (
    <span
      className={`voice-wave voice-wave-${tone}${active ? ' is-active' : ''} ${className}`.trim()}
      aria-hidden="true"
    >
      {weights.map((w, idx) => (
        <span
          key={idx}
          className="voice-wave-bar"
          style={{
            '--bar-h': `${Math.round(w * 100)}%`,
            '--bar-delay': `${(idx * 65) % 480}ms`,
          }}
        />
      ))}
    </span>
  );
}

/**
 * ShimmerButton (inspired by 21st.dev Shimmer Button)
 * Subtle light-glint sweep on primary CTAs without harsh flashing.
 */
export function ShimmerButton({ href, className = '', children, ...props }) {
  const cls = `shimmer-btn ${className}`.trim();
  if (href) {
    return (
      <Link href={href} className={cls} {...props}>
        <span className="shimmer-btn-sheen" aria-hidden="true" />
        <span className="shimmer-btn-content">{children}</span>
      </Link>
    );
  }
  return (
    <button type="button" className={cls} {...props}>
      <span className="shimmer-btn-sheen" aria-hidden="true" />
      <span className="shimmer-btn-content">{children}</span>
    </button>
  );
}

/**
 * BlurFadeText (inspired by 21st.dev Blur Fade / Text Morph)
 * Gentle vertical blur-fade entrance when dynamic copy or slogans change.
 */
export function BlurFadeText({ as: Component = 'span', textKey, className = '', children, ...props }) {
  return (
    <Component key={textKey} className={`blur-fade-in ${className}`.trim()} {...props}>
      {children}
    </Component>
  );
}

/**
 * BorderBeam (inspired by 21st.dev / Magic UI Border Beam)
 * Thin traveling emerald highlight along the card border for a single featured card.
 */
export function BorderBeam() {
  return <span className="border-beam" aria-hidden="true" />;
}
