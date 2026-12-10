import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  WHEELCHAIR_CLOSED_LINE,
  WHEELCHAIR_FORM_CLOSED_ERROR,
  WHEELCHAIR_JOIN_HREF,
  WHEELCHAIR_POWER_ERROR,
  WHEELCHAIR_TRANSFER_LINE,
  wheelchairRidesOpen,
} from '../lib/wheelchair-waitlist';
import { PASSENGER_MOBILITY_OPTIONS, mobilityLabel } from '../lib/trip-request';
import { cardFor, CARE } from '../lib/quote';
import { payAtBookingLine } from '../lib/pay-at-booking';
import { validateDetails } from '../lib/trip-details';

/**
 * Wheelchair rides are CLOSED on every surface (Phil, 2026-12-09 — Spec 2).
 *
 * What this pins:
 *   1. The closure switch is off and stays a code constant — NOT the
 *      NEXT_PUBLIC_WAV_LIVE env switch (lib/wav.ts), which changes no
 *      booking behaviour.
 *   2. The ambulatory door: 'wheelchair_transfer' exists alongside
 *      'wheelchair' (old rows keep their value), prices on the CARE card
 *      (never the WAV card, never lib/quote.ts edits) and pays at booking
 *      like any Care ride.
 *   3. A power chair or scooter on the transfer option is refused with
 *      WHEELCHAIR_POWER_ERROR; a manual chair is accepted. Phil's ruling:
 *      the rider transfers UNAIDED — the label and the shared line say so.
 *   4. The API route carries the refusal, and no page under app/ deep-links
 *      a bookable wheelchair request any more (seoRequest mobility).
 */

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

let n = 0;
function t(name: string, fn: () => void) {
  fn();
  n++;
  console.log(`ok - ${name}`);
}

t('the closure switch is off', () => {
  assert.equal(wheelchairRidesOpen(), false);
  assert.equal(WHEELCHAIR_JOIN_HREF, '/charlotte/wheelchair-transport#join-list');
  assert.equal(WHEELCHAIR_CLOSED_LINE, 'Wheelchair rides are not open yet.');
});

t("the transfer wording is Phil's no-driver-help ruling, verbatim", () => {
  assert.equal(
    WHEELCHAIR_TRANSFER_LINE,
    'A rider who uses a wheelchair and can move to a vehicle seat on their own rides today on Tassy Care. The driver does not help with the move — the folding chair rides in the back.',
  );
  assert.ok(WHEELCHAIR_FORM_CLOSED_ERROR.includes('can move to a vehicle seat unaided'));
});

t('both mobility values exist; wheelchair keeps its label for old rows', () => {
  const values = PASSENGER_MOBILITY_OPTIONS.map((m) => m.value);
  assert.ok(values.includes('wheelchair_transfer'));
  assert.ok(values.includes('wheelchair'));
  const transfer = PASSENGER_MOBILITY_OPTIONS.find((m) => m.value === 'wheelchair_transfer');
  assert.equal(transfer?.label, 'Wheelchair, can move to a vehicle seat unaided');
  assert.equal(mobilityLabel('wheelchair'), 'Wheelchair, stays in the chair (not open yet)');
  assert.equal(mobilityLabel('wheelchair_transfer'), 'Wheelchair, can move to a vehicle seat unaided');
});

t('a transfer ride prices on the Care card and pays at booking', () => {
  assert.equal(cardFor('care', 'wheelchair_transfer'), CARE);
  assert.equal(payAtBookingLine('care', 'wheelchair_transfer'), true);
  assert.equal(payAtBookingLine('care', 'wheelchair'), false);
});

t('validateDetails refuses power and scooter on transfer, accepts manual', () => {
  for (const chair of ['power', 'scooter']) {
    const r = validateDetails('care', { wheelchair_type: chair }, { mobility: 'wheelchair_transfer' });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.errors.wheelchair_type, WHEELCHAIR_POWER_ERROR);
  }
  const manual = validateDetails('care', { wheelchair_type: 'manual' }, { mobility: 'wheelchair_transfer' });
  if (!manual.ok) assert.equal(manual.errors.wheelchair_type, undefined);
  // The refusal is scoped to the transfer value: stays-in-chair is the
  // API's refusal, not this one.
  const stays = validateDetails('care', { wheelchair_type: 'power' }, { mobility: 'wheelchair' });
  if (!stays.ok) assert.equal(stays.errors.wheelchair_type, undefined);
});

t('the trip-request API refuses mobility=wheelchair with the closed error', () => {
  const route = read('app/api/trip-request/route.ts');
  assert.ok(route.includes('wheelchairRidesOpen()'));
  assert.ok(route.includes('WHEELCHAIR_FORM_CLOSED_ERROR'));
  assert.ok(route.includes("data.mobility === 'wheelchair'"));
});

t("no file under app/ passes mobility:'wheelchair' to seoRequest", () => {
  const hits: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (['.ts', '.tsx'].includes(extname(p))) {
        const text = readFileSync(p, 'utf8');
        if (/seoRequest\([\s\S]{0,160}?mobility:\s*'wheelchair'/.test(text)) {
          hits.push(relative(ROOT, p));
        }
      }
    }
  };
  walk(join(ROOT, 'app'));
  assert.deepEqual(hits, []);
});

console.log(`\n${n} wheelchair-closed checks passed`);
