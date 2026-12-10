import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  WHEELCHAIR_CONFIRM_BODY,
  WHEELCHAIR_CONFIRM_DUPLICATE,
  WHEELCHAIR_CONFIRM_FOUNDING_BODY,
  WHEELCHAIR_NOT_A_BOOKING,
  WHEELCHAIR_OFFER_FULL_LINE,
  WHEELCHAIR_OFFER_LINE,
  WHEELCHAIR_OFFER_TERMS,
  cleanWheelchairNeeds,
  wheelchairWaitlistSchema,
} from '../lib/wheelchair-waitlist';
import { POST } from '../app/api/wheelchair-waitlist/route';

/**
 * Wheelchair transportation — the JOIN LIST (Phil, 2026-12-09).
 *
 * What this pins:
 *   1. The schema takes a valid lead and refuses a bad ZIP, a missing
 *      consent, and (at the route, before any storage) an empty needs
 *      list — the three ways a join can be unusable.
 *   2. The founding-offer wording is EXACTLY Phil's term, in the
 *      constants and nowhere else: no page or route file types the offer
 *      out, and no constant carries a date, a month, a year or a "soon" —
 *      Tassy has no opening date to give and will not guess one.
 *   3. Every confirmation the joiner can be shown says joining is not a
 *      booking. (The duplicate line is paired with WHEELCHAIR_NOT_A_BOOKING
 *      in the form's confirmation box; the box renders it for every
 *      outcome, which the form-source check below pins.)
 *   4. The route never writes the founding flag: the database trigger
 *      decides the first 10, the route only reads the decision back.
 *   5. The page is the join-list page now: it carries the not-open block
 *      and the #join-list section, and none of the booking-era strings
 *      survive in its source.
 */

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

let n = 0;
async function t(name: string, fn: () => void | Promise<void>) {
  await fn();
  n++;
  console.log(`ok - ${name}`);
}

const good = (over: Record<string, unknown> = {}) => ({
  contact_name: 'Dana Reed',
  rider_relation: 'family',
  email: 'dana@pw-wav.invalid',
  phone: '704-555-0188',
  pickup_zip: '28214',
  chair_type: 'power',
  ride_needs: ['dialysis', 'doctor_therapy'],
  frequency: 'several_per_week',
  extra_notes: null,
  consent_contact: true,
  hp_token: '',
  elapsedMs: 20_000,
  ...over,
});

const parse = (v: Record<string, unknown>) => wheelchairWaitlistSchema.safeParse(good(v));
const post = (v: Record<string, unknown>) =>
  POST(
    new Request('http://localhost/api/wheelchair-waitlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(good(v)),
    }),
  );

await t('schema: a valid lead parses, with needs cleaned to known keys in screen order', () => {
  const r = parse({ ride_needs: ['other', 'dialysis', 'dialysis', 'nonsense'] });
  assert.ok(r.success, 'valid lead should parse');
  assert.deepEqual(cleanWheelchairNeeds(r.data.ride_needs), ['dialysis', 'other']);
  assert.deepEqual(cleanWheelchairNeeds('not-an-array'), []);
  assert.deepEqual(cleanWheelchairNeeds([]), []);
});

await t('schema: a bad ZIP is refused', () => {
  for (const pickup_zip of ['2821', '282145', '2821A', '']) {
    assert.equal(parse({ pickup_zip }).success, false, `ZIP ${pickup_zip} should fail`);
  }
});

await t('schema: missing consent is refused', () => {
  assert.equal(parse({ consent_contact: false }).success, false);
});

await t('route: an empty needs list is a 400 with a per-field error, before any storage', async () => {
  const res = await post({ ride_needs: [] });
  assert.equal(res.status, 400);
  const json = (await res.json()) as { fieldErrors?: Record<string, string> };
  assert.ok(json.fieldErrors?.ride_needs, 'the needs field carries the error');
});

await t('route: a bad ZIP is a 400 from the route as well', async () => {
  const res = await post({ pickup_zip: '2820' });
  assert.equal(res.status, 400);
});

await t("the offer line is Phil's exact term and nothing else", () => {
  assert.equal(
    WHEELCHAIR_OFFER_LINE,
    'The first 10 people who join get 5% off their first wheelchair ride when the service opens.',
  );
});

await t('no wording constant carries a date or a promise of timing', () => {
  const wording = [
    WHEELCHAIR_OFFER_LINE,
    WHEELCHAIR_OFFER_FULL_LINE,
    WHEELCHAIR_OFFER_TERMS,
    WHEELCHAIR_NOT_A_BOOKING,
    WHEELCHAIR_CONFIRM_FOUNDING_BODY,
    WHEELCHAIR_CONFIRM_BODY,
    WHEELCHAIR_CONFIRM_DUPLICATE,
  ].join('\n');
  assert.ok(
    !/january|february|march|april|may|june|july|august|september|october|november|december/i.test(wording),
    'no month names',
  );
  assert.ok(!/\b(19|20)\d{2}\b/.test(wording), 'no years');
  assert.ok(!/soon|this spring|launching/i.test(wording), 'no timing promises');
});

await t('every confirmation says joining is not a booking', () => {
  assert.ok(WHEELCHAIR_CONFIRM_FOUNDING_BODY.includes('not a booking'));
  assert.ok(WHEELCHAIR_CONFIRM_BODY.includes('not a booking'));
  assert.ok(WHEELCHAIR_NOT_A_BOOKING.includes('not a booking'));
  // The duplicate outcome is shown in the same confirmation box, which
  // renders WHEELCHAIR_NOT_A_BOOKING under every outcome.
  const form = read('components/wheelchair/WheelchairWaitlistForm.tsx');
  assert.ok(form.includes('WHEELCHAIR_CONFIRM_DUPLICATE'), 'the form shows the duplicate line');
  assert.ok(
    form.includes('WHEELCHAIR_NOT_A_BOOKING'),
    'the form renders the not-a-booking line in the confirmation box',
  );
});

await t('the route never writes the founding flag', () => {
  const route = read('app/api/wheelchair-waitlist/route.ts');
  assert.ok(!/founding_offer\s*:/.test(route), 'the insert payload must not set founding_offer');
  assert.ok(!route.includes('founding_pct'), 'the route must not mention founding_pct at all');
});

await t('the page is the join-list page, with no booking-era strings left', () => {
  const page = read('app/charlotte/wheelchair-transport/page.tsx');
  assert.ok(page.includes('wheelchair-not-open'), 'the not-open block is on the page');
  assert.ok(page.includes('#join-list'), 'the page links to the join list');
  for (const banned of [
    'Request a wheelchair ride',
    'when you book,',
    'Same-day requests',
    "mobility: 'wheelchair'",
    '5%',
  ]) {
    assert.ok(!page.includes(banned), `the page must not contain ${JSON.stringify(banned)}`);
  }
});

console.log(`\n${n} wheelchair-waitlist checks passed`);
