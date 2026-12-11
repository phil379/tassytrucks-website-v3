// Decorative holiday bow that sits on the top-left corner of the header
// logo tile (Phil, Dec 11, 2026). Drawn as inline SVG so it stays crisp at
// every size and ships no image file. Sized as a share of the tile and
// rotated slightly, the way a real ribbon bow sits. Purely decorative:
// aria-hidden, pointer-events off, and absolutely positioned so it can
// never shift the header layout.
export default function HolidayBow() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 120 96"
      className="pointer-events-none absolute z-10"
      style={{
        left: '-10%',
        top: '-9%',
        width: '56%',
        transform: 'rotate(-14deg)',
        filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))',
      }}
    >
      {/* tails */}
      <path d="M52 44 C46 58 40 72 30 84 L44 82 L50 90 C54 74 56 58 57 46 Z" fill="#7d1220" />
      <path d="M68 44 C74 58 80 72 90 84 L76 82 L70 90 C66 74 64 58 63 46 Z" fill="#7d1220" />
      {/* loops */}
      <path d="M58 40 C44 14 16 6 9 22 C3 36 16 52 36 51 C48 50 55 46 58 40 Z" fill="#a31621" stroke="#5f0d1b" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M62 40 C76 14 104 6 111 22 C117 36 104 52 84 51 C72 50 65 46 62 40 Z" fill="#a31621" stroke="#5f0d1b" strokeWidth="1.5" strokeLinejoin="round" />
      {/* loop folds */}
      <path d="M56 39 C46 28 32 22 20 24 C30 30 44 38 54 43 Z" fill="#7d1220" opacity="0.55" />
      <path d="M64 39 C74 28 88 22 100 24 C90 30 76 38 66 43 Z" fill="#7d1220" opacity="0.55" />
      {/* knot */}
      <rect x="51" y="31" width="18" height="17" rx="5" fill="#b81f2d" stroke="#5f0d1b" strokeWidth="1.5" />
    </svg>
  );
}
