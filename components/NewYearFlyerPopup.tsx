'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/**
 * The New Year greeting (Phil, 2026-12-25): the Happy New Year flyer hung from the
 * top of the page like an ornament — the same gold string, bauble cap, pine sprig
 * and slow sway as the Christmas greeting — shown once per session inside its own
 * window only: New Year's Eve (Dec 31, 2026) through Jan 2, 2027, gone at midnight
 * ET on Jan 3. Dismissible three ways: the ×, a click on the dimmed page, or
 * Escape. Never shown on transactional pages (booking form, payment, receipts,
 * ops, facility). It removes itself when the window closes — no deploy needed.
 *
 * Sequencing: the Christmas greeting's window overlaps Dec 31–Jan 1. This popup
 * waits until the Christmas flyer has been shown this session (its seen-key is
 * set when it appears) AND its dialog has left the page, so the two greetings
 * never stack — Christmas first, then this one.
 */

const SEEN_KEY = 'new-year-flyer-seen';
const CODE = 'new-year-2027';
const STARTS_AT = '2026-12-31T00:00:00-05:00';
/** Exclusive: the first moment the greeting is over (midnight ET, Jan 3, 2027). */
const ENDS_AT = '2027-01-03T00:00:00-05:00';
const EXCLUDED_PREFIXES = ['/request', '/pay', '/r/', '/ops', '/facility'];

const XMAS_SEEN_KEY = 'christmas-flyer-seen';
const XMAS_CODE = 'christmas-2026';
const XMAS_ENDS_AT = '2027-01-02T00:00:00-05:00';
const XMAS_DIALOG_LABEL = 'Merry Christmas from Tassy Transportation';

const GOLD = '#C8932E';

function newYearActive(at: Date): boolean {
  const t = at.getTime();
  if (Number.isNaN(t)) return false;
  return t >= Date.parse(STARTS_AT) && t < Date.parse(ENDS_AT);
}

function christmasClear(): boolean {
  if (Date.now() >= Date.parse(XMAS_ENDS_AT)) return true;
  if (sessionStorage.getItem(XMAS_SEEN_KEY) !== XMAS_CODE) return false;
  return document.querySelector(`[aria-label="${XMAS_DIALOG_LABEL}"]`) === null;
}

/** Pine sprig with berries, drawn where the string meets the top of the page. */
function Sprig() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 160 40"
      style={{ display: 'block', width: 170, height: 42, margin: '0 auto' }}
    >
      <path d="M80 6 C60 2 34 4 12 16 C32 18 56 16 78 12 Z" fill="#1E4634" />
      <path d="M80 6 C100 2 126 4 148 16 C128 18 104 16 82 12 Z" fill="#1E4634" />
      <path d="M80 12 C64 10 44 12 26 22 C44 24 64 20 79 17 Z" fill="#2A5A43" />
      <path d="M80 12 C96 10 116 12 134 22 C116 24 96 20 81 17 Z" fill="#2A5A43" />
      <circle cx="66" cy="14" r="5" fill="#B81B29" />
      <circle cx="94" cy="14" r="5" fill="#B81B29" />
      <circle cx="80" cy="18" r="5.5" fill="#D2202F" />
      <circle cx="78" cy="16" r="1.6" fill="#F4EFE0" opacity="0.7" />
    </svg>
  );
}

export default function NewYearFlyerPopup() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [entered, setEntered] = useState(false);

  const excluded = EXCLUDED_PREFIXES.some((p) => pathname?.startsWith(p));

  useEffect(() => {
    if (excluded) return;
    if (sessionStorage.getItem(SEEN_KEY) === CODE) return;
    if (!newYearActive(new Date())) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = setInterval(() => {
      if (!christmasClear()) return;
      clearInterval(poll);
      timer = setTimeout(() => {
        sessionStorage.setItem(SEEN_KEY, CODE);
        setVisible(true);
        requestAnimationFrame(() => setEntered(true));
      }, 500);
    }, 800);
    return () => { clearInterval(poll); if (timer) clearTimeout(timer); };
  }, [excluded]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setVisible(false); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [visible]);

  if (!visible || excluded) return null;

  const close = () => setVisible(false);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Happy New Year from Tassy Transportation"
      onClick={close}
      style={{
        position: 'fixed', inset: 0, zIndex: 90,
        background: 'rgba(5,6,8,0.66)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        padding: '0 18px 18px',
        opacity: entered ? 1 : 0, transition: 'opacity 220ms ease',
        overflowY: 'auto',
      }}
    >
      <style>{`
        @keyframes nySway {
          0%, 100% { transform: rotate(1.3deg); }
          50% { transform: rotate(-1.3deg); }
        }
        @media (prefers-reduced-motion: reduce) {
          .ny-hang { animation: none !important; }
        }
      `}</style>
      <div
        className="ny-hang"
        onClick={(e) => e.stopPropagation()}
        style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          transformOrigin: '50% 0',
          animation: entered ? 'nySway 5.5s ease-in-out 900ms infinite' : undefined,
          translate: entered ? '0 0' : '0 -26px',
          transition: 'translate 450ms cubic-bezier(0.22, 1.2, 0.36, 1)',
        }}
      >
        {/* the string, from the top of the page down to the ornament cap */}
        <div style={{ position: 'relative', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)' }}>
            <Sprig />
          </div>
          <div
            aria-hidden="true"
            style={{
              width: 3, height: 74, marginTop: 8,
              background: `linear-gradient(180deg, ${GOLD}, #8f6a1d)`,
              borderRadius: 2,
            }}
          />
          {/* bauble cap + hanging loop */}
          <div
            aria-hidden="true"
            style={{
              width: 16, height: 16, borderRadius: '50%',
              border: `3px solid ${GOLD}`, marginBottom: -4,
            }}
          />
          <div
            aria-hidden="true"
            style={{
              width: 64, height: 20, borderRadius: '6px 6px 3px 3px',
              background: 'linear-gradient(180deg, #E9BC55, #B8860B)',
              boxShadow: 'inset 0 2px 3px rgba(255,255,255,0.55), 0 2px 5px rgba(0,0,0,0.4)',
            }}
          />
        </div>

        <div style={{ position: 'relative', marginTop: 2 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/new-year-flyer-2027.jpg"
            alt="Happy New Year — thank you for riding with us, here's to 2027. From all of us at Tassy Transportation. We Transport With Care. (704) 941-8508, tassytrucks.com"
            width={880}
            height={880}
            style={{
              display: 'block',
              width: 'min(88vw, 68vh, 430px)',
              maxWidth: 430,
              height: 'auto',
              borderRadius: 18,
              border: `3px solid ${GOLD}`,
              boxShadow: '0 30px 60px rgba(0,0,0,0.55)',
            }}
          />
          <button
            type="button"
            onClick={close}
            aria-label="Close New Year greeting"
            style={{
              position: 'absolute', top: -14, right: -14,
              width: 38, height: 38, borderRadius: '50%',
              background: '#141310', color: '#F4EFE0',
              border: `2px solid ${GOLD}`,
              fontSize: 20, lineHeight: 1, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 6px 16px rgba(0,0,0,0.5)',
            }}
          >
            ×
          </button>
        </div>
      </div>
    </div>
  );
}
