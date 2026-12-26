'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Falling snow for the Christmas window (Phil, 2026-12-25): gentle snowflakes
 * drift down over the public pages from Christmas Day until the greeting window
 * closes at midnight ET on Jan 2, 2027 — the same window as the Christmas flyer,
 * so the snow removes itself with no deploy. Pure decoration: the canvas never
 * takes clicks, it sits below the flyer popup (z 90), it pauses when the tab is
 * hidden, and visitors who prefer reduced motion get no snow at all. Never shown
 * on transactional pages (booking form, payment, receipts, ops, facility).
 */

const STARTS_AT = '2026-12-25T00:00:00-05:00';
/** Exclusive: the first moment the window is over (midnight ET, Jan 2, 2027). */
const ENDS_AT = '2027-01-02T00:00:00-05:00';
const EXCLUDED_PREFIXES = ['/request', '/pay', '/r/', '/ops', '/facility'];

function snowActive(at: Date): boolean {
  const t = at.getTime();
  if (Number.isNaN(t)) return false;
  return t >= Date.parse(STARTS_AT) && t < Date.parse(ENDS_AT);
}

type Flake = {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  phase: number;
  opacity: number;
};

export default function Snowfall() {
  const pathname = usePathname();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const excluded = EXCLUDED_PREFIXES.some((p) => pathname?.startsWith(p));
  const active = !excluded && snowActive(new Date());

  useEffect(() => {
    if (!active) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let running = true;
    let flakes: Flake[] = [];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const seed = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const count = Math.max(50, Math.min(150, Math.round(w / 11)));
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.8 + Math.random() * 2.4,
        speed: 0.35 + Math.random() * 0.95,
        drift: 0.3 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.35 + Math.random() * 0.55,
      }));
    };

    const resize = () => {
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
    };

    const tick = () => {
      if (running) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        ctx.clearRect(0, 0, w, h);
        const now = performance.now() / 1000;
        for (const f of flakes) {
          f.y += f.speed;
          const x = f.x + Math.sin(now * 0.7 + f.phase) * 22 * f.drift;
          if (f.y - f.r > h) {
            f.y = -f.r;
            f.x = Math.random() * w;
          }
          ctx.beginPath();
          ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${f.opacity})`;
          ctx.fill();
        }
      }
      raf = requestAnimationFrame(tick);
    };

    const onVisibility = () => { running = document.visibilityState === 'visible'; };

    resize();
    raf = requestAnimationFrame(tick);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed', inset: 0, zIndex: 80,
        pointerEvents: 'none',
      }}
    />
  );
}
