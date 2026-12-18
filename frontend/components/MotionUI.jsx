'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Subtle one-shot opacity + translateY entrance when content changes.
 * Respects prefers-reduced-motion via CSS.
 */
export function FadeIn({ as: Component = 'div', contentKey, className = '', children, ...props }) {
  return (
    <Component key={contentKey} className={`fade-in ${className}`.trim()} {...props}>
      {children}
    </Component>
  );
}

/**
 * Smooth ease-out numerical transition when values change interactively (e.g. slider).
 * Honors prefers-reduced-motion immediately.
 */
export function NumberTicker({ value, duration = 220, suffix = '', formatLocale = 'th-TH' }) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(target);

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
      setDisplay(Math.round(start + (target - start) * eased));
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
