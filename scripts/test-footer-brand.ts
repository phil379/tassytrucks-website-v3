import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * Footer brand and contact (Phil, 2026-11-14): the name and logo were too small, and
 * partners@tassytrucks.com broke onto two lines on desktop and on phones.
 */
const f = readFileSync('components/Footer.tsx', 'utf8');
assert.ok(/logo-cream\.svg" alt="Tassy Transportation" className="h-24 w-24 sm:h-32 sm:w-32 shrink-0"/.test(f), 'logo 96px on phones, 128px from sm');
assert.ok(/serif text-2xl sm:text-3xl lg:text-2xl min-\[1500px\]:text-3xl font-semibold leading-tight">Tassy Transportation/.test(f), 'name 24px / 30px, one size down in the stacked lg lockup');
assert.ok(/serif italic text-base sm:text-lg mt-1/.test(f), 'tagline scaled to match');
// Contact lines never break, and the column can always hold them.
assert.ok(/<ul className="mt-3 space-y-2 text-sm whitespace-nowrap">/.test(f), 'contact lines stay on one line');
assert.ok(!/break-words/.test(f), 'no forced mid-word breaks in the footer');
assert.ok(/<div className="col-span-2 sm:col-span-1">\s*<div className="eyebrow opacity-60 text-current">Contact<\/div>/.test(f), 'phones: Contact spans the full width');
// The Careers column renders in both gate states since 2026-11-21 (closed = the
// interest-list link), so there are always 3 link columns and one grid track set.
assert.ok(f.includes('lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_max-content]'), 'large screens: Contact column sized to content (3 link columns)');
assert.ok(!f.includes('repeat(2,minmax(0,1fr))'), 'the two-link-column grid variant is gone with the hidden Careers column');
console.log('ok - footer brand is larger and every contact line stays on one line');
