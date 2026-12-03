import assert from 'node:assert/strict';
import {
  GRADE_BANDS,
  buildReservationRow,
  cleanCampaignSource,
  gradeBandLabel,
  reservationSchema,
} from '../lib/school-routes';
import { POST } from '../app/api/school-route-reservation/route';

/**
 * Tassy Scholar — waitlist campaign fields (Dec 3, 2026).
 *
 * What this pins:
 *   1. The grade bands are the four the campaign counts on, with labels.
 *   2. A campaign source tag from a URL is cleaned to a slug, never stored
 *      raw, and defaults to 'website'.
 *   3. The reservation schema requires the grade band always, and the
 *      6:40 AM answer exactly when the family needs mornings.
 *   4. buildReservationRow shapes the insert payload: legacy columns
 *      unchanged, the campaign answers present BOTH as their own columns
 *      (the `campaign` part) and inside schedule_notes (so a base-only
 *      fallback insert loses nothing), and the per-child jsonb now carries
 *      the grade band instead of "not collected".
 *   5. The route itself: bot discards and validation failures behave as
 *      before, with per-field errors for the new fields. (The happy path
 *      reaches Supabase and is exercised live after merge, not here.)
 */

let n = 0;
async function t(name: string, fn: () => void | Promise<void>) {
  await fn();
  n++;
  console.log(`ok - ${name}`);
}

const good = (over: Record<string, unknown> = {}) => ({
  guardian_name: 'Dana Reed',
  email: 'dana@pw-route.invalid',
  phone: '704-555-0188',
  school: 'Charlotte Catholic',
  area: 'Park Road / Montford',
  child_count: 2,
  direction: 'round_trip',
  grade_band: '3_5',
  early_pickup_ok: false,
  campaign_source: 'fb-diocese',
  late_run: true,
  start_window: 'this_semester',
  consent_contact: true,
  hp_token: '',
  elapsedMs: 20_000,
  ...over,
});

const parse = (v: Record<string, unknown>) => reservationSchema.safeParse(good(v));

await t('grade bands: the four campaign bands, in school order, with labels', () => {
  assert.deepEqual(
    GRADE_BANDS.map((b) => b.key),
    ['k_2', '3_5', '6_8', '9_12'],
  );
  assert.equal(gradeBandLabel('k_2'), 'Kindergarten – 2nd grade');
  assert.equal(gradeBandLabel('9_12'), '9th – 12th grade');
});

await t('campaign source: cleaned to a slug, defaulting to "website"', () => {
  assert.equal(cleanCampaignSource(undefined), 'website');
  assert.equal(cleanCampaignSource(null), 'website');
  assert.equal(cleanCampaignSource(''), 'website');
  assert.equal(cleanCampaignSource('   '), 'website');
  assert.equal(cleanCampaignSource('website'), 'website');
  assert.equal(cleanCampaignSource('FB-Diocese Group!'), 'fb-diocese-group');
  assert.equal(cleanCampaignSource('meta_ads'), 'meta-ads');
  assert.equal(cleanCampaignSource('a'.repeat(80)), 'a'.repeat(40));
  // Nothing URL-shaped survives: no slashes, no query strings, no markup.
  assert.equal(cleanCampaignSource('https://x.test/?a=b'), 'https-x-test-a-b');
});

await t('schema: a complete campaign reservation parses', () => {
  const r = parse({});
  assert.ok(r.success);
  assert.equal(r.success && r.data.grade_band, '3_5');
  assert.equal(r.success && r.data.early_pickup_ok, false);
});

await t('schema: grade band is required and must be a listed band', () => {
  assert.equal(parse({ grade_band: undefined }).success, false);
  assert.equal(parse({ grade_band: '' }).success, false);
  assert.equal(parse({ grade_band: 'college' }).success, false);
  assert.ok(parse({ grade_band: 'k_2' }).success);
});

await t('schema: the 6:40 AM answer is required for morning families only', () => {
  assert.equal(parse({ direction: 'round_trip', early_pickup_ok: undefined }).success, false);
  assert.equal(parse({ direction: 'am', early_pickup_ok: undefined }).success, false);
  assert.ok(parse({ direction: 'am', early_pickup_ok: true }).success);
  const pm = parse({ direction: 'pm', early_pickup_ok: undefined });
  assert.ok(pm.success);
  assert.equal(pm.success && pm.data.early_pickup_ok, undefined);
});

await t('schema: campaign source is optional — the row builder defaults it', () => {
  assert.ok(parse({ campaign_source: undefined }).success);
  assert.equal(parse({ campaign_source: 'x'.repeat(121) }).success, false);
});

await t('row: legacy columns carry exactly what the route used to write', () => {
  const parsed = parse({});
  assert.ok(parsed.success);
  const { base } = buildReservationRow(parsed.data, { desiredStart: '2026-12-10', isTestData: true });
  assert.equal(base.guardian_name, 'Dana Reed');
  assert.equal(base.home_address, 'Park Road / Montford');
  assert.equal(base.direction, 'round_trip');
  assert.equal(base.desired_start, '2026-12-10');
  assert.equal(base.consent_contact, true);
  assert.equal(base.is_test_data, true);
  assert.deepEqual(base.reasons, []);
  assert.equal(base.friday_differs, false);
});

await t('row: children jsonb carries the grade band, one entry per child', () => {
  const parsed = parse({});
  assert.ok(parsed.success);
  const { base } = buildReservationRow(parsed.data, { desiredStart: '2026-12-10', isTestData: false });
  assert.deepEqual(base.children, [
    { school_name: 'Charlotte Catholic', grade_or_age: '3rd – 5th grade' },
    { school_name: 'Charlotte Catholic', grade_or_age: '3rd – 5th grade' },
  ]);
});

await t('row: campaign columns are split out, cleaned, and mirrored in the notes', () => {
  const parsed = parse({ campaign_source: 'Meta Ads!' });
  assert.ok(parsed.success);
  const { base, campaign } = buildReservationRow(parsed.data, {
    desiredStart: '2026-12-10',
    isTestData: false,
  });
  assert.deepEqual(campaign, {
    grade_band: '3_5',
    early_pickup_ok: false,
    campaign_source: 'meta-ads',
  });
  // The fallback guarantee: a base-only insert still records every answer.
  assert.match(base.schedule_notes, /Grade band: 3rd – 5th grade\./);
  assert.match(base.schedule_notes, /6:40 AM first pickup: not acceptable\./);
  assert.match(base.schedule_notes, /Campaign source: meta-ads\./);
  // …and the base row itself never carries the migration's columns.
  assert.equal('grade_band' in base, false);
  assert.equal('campaign_source' in base, false);
});

await t('row: an afternoons-only family has no 6:40 answer anywhere', () => {
  const parsed = parse({ direction: 'pm', early_pickup_ok: undefined });
  assert.ok(parsed.success);
  const { base, campaign } = buildReservationRow(parsed.data, {
    desiredStart: '2026-12-10',
    isTestData: false,
  });
  assert.equal(campaign.early_pickup_ok, null);
  assert.doesNotMatch(base.schedule_notes, /6:40/);
});

function post(body: unknown): Promise<Response> {
  return POST(
    new Request('http://localhost/api/school-route-reservation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

await t('route: a tripped honeypot is discarded with a null id', async () => {
  const res = await post(good({ hp_token: 'spammy' }));
  assert.equal(res.status, 200);
  const json = (await res.json()) as { ok: boolean; id: string | null };
  assert.equal(json.ok, true);
  assert.equal(json.id, null);
});

await t('route: a missing grade band answers 400 with a per-field error', async () => {
  const res = await post(good({ grade_band: undefined }));
  assert.equal(res.status, 400);
  const json = (await res.json()) as { ok: boolean; fieldErrors: Record<string, string> };
  assert.equal(json.ok, false);
  assert.ok(json.fieldErrors.grade_band);
});

await t('route: a morning family without the 6:40 answer answers 400 for that field', async () => {
  const res = await post(good({ early_pickup_ok: undefined }));
  assert.equal(res.status, 400);
  const json = (await res.json()) as { ok: boolean; fieldErrors: Record<string, string> };
  assert.equal(json.ok, false);
  assert.ok(json.fieldErrors.early_pickup_ok);
});

console.log(`${n} passed`);
