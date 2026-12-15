import { test, expect } from '@playwright/test';
import {
  ROUTE_OPENS_AT_FAMILIES,
  SCHOLAR_LADDER,
  SCHOLAR_RATES,
  reservationSchema,
} from '@/lib/school-routes';

/**
 * Tassy Scholar — route formation (Phil, 2026-12-01).
 *
 * What these specs pin down:
 *   1. The published prices and the step-down ladder are exactly the figures Phil decided.
 *   2. /school sells route FORMATION: a reserve-a-seat form, no "coming soon", no start date,
 *      and not one insurance or coverage claim.
 *   3. The reservation form validates what the server will accept.
 *   4. The other pages that mention Scholar agree with /school.
 */

const goodReservation = (over: Record<string, unknown> = {}) => ({
  guardian_name: 'Dana Reed',
  email: 'dana@pw-route.invalid',
  phone: '704-555-0188',
  school: 'Charlotte Catholic',
  area: 'Park Road / Montford',
  child_count: 1,
  direction: 'round_trip',
  grade_band: '6_8',
  early_pickup_ok: true,
  campaign_source: 'website',
  late_run: false,
  start_window: 'this_semester',
  consent_contact: true,
  hp_token: '',
  elapsedMs: 20_000,
  ...over,
});

/** A claim about coverage or insurance, which this line may not make while insurance is being placed. */
const COVERAGE_CLAIM = /insur|coverage|covered|liabilit|bonded|indemn/i;
/** A start date, or a season/term a family could read as one. January is not
 *  in this list on purpose: since the Dec 3, 2026 price-policy ruling, the
 *  term-reset rule names August and January as the months a price may rise
 *  (with 30 days' written notice). That is a price rule, not a start date. */
const START_DATE = /\bspring\b|\b2027\b|\bfebruary\b|starts?\s+(on|in)\b|now enrolling/i;

/* ── the numbers ──────────────────────────────────────────────────────────── */

test('the published prices are exactly the ones Phil decided', () => {
  expect(SCHOLAR_RATES).toMatchObject({
    sharedSchoolYear: 575,
    sharedMonthToMonth: 625,
    oneWay: 375,
    dedicated: 1195,
    lateRunMonthly: 175,
    lateRunPerRide: 30,
  });
  expect(SCHOLAR_LADDER.map((l) => [l.seats, l.price])).toEqual([
    ['2 seats', 795],
    ['3 seats', 675],
    ['4+ seats', 575],
  ]);
  expect(ROUTE_OPENS_AT_FAMILIES).toBe(3);
  // The price steps DOWN as the route fills, and the last step is the shared school-year price.
  const prices = SCHOLAR_LADDER.map((l) => l.price);
  expect([...prices].sort((a, b) => b - a)).toEqual(prices);
  expect(prices[prices.length - 1]).toBe(SCHOLAR_RATES.sharedSchoolYear);
});

test('the bus-fee comparison line is gone (Dec 3, 2026 ruling)', async ({ page }) => {
  // Phil / Claude, 2026-12-03: no bus-program criticism anywhere on /school —
  // no bus-fee comparison, no MACS ride-length criticism. The BUS_FEE_LINE
  // constant was removed from lib/school-routes; this pins its absence.
  await page.goto('/school');
  const main = page.locator('main');
  await expect(main).not.toContainText('School buses charge');
  await expect(main).not.toContainText('what the school buses are built to do');
});

/* ── the reservation schema ───────────────────────────────────────────────── */

test('the reservation schema accepts a complete reservation and refuses an incomplete one', () => {
  expect(reservationSchema.safeParse(goodReservation()).success).toBe(true);
  const bad = (over: Record<string, unknown>) => reservationSchema.safeParse(goodReservation(over)).success;
  expect(bad({ guardian_name: '' }), 'name').toBe(false);
  expect(bad({ email: 'nope' }), 'email').toBe(false);
  expect(bad({ phone: '123' }), 'phone').toBe(false);
  expect(bad({ school: 'Hogwarts' }), 'school must be one of the listed choices').toBe(false);
  expect(bad({ area: '' }), 'area').toBe(false);
  expect(bad({ child_count: 0 }), 'children 0').toBe(false);
  expect(bad({ child_count: 9 }), 'children 9').toBe(false);
  expect(bad({ direction: 'sideways' }), 'direction').toBe(false);
  expect(bad({ grade_band: undefined }), 'grade band must be answered').toBe(false);
  expect(bad({ grade_band: 'college' }), 'grade band must be one of the listed bands').toBe(false);
  // The 6:40 AM answer is required exactly when the family needs mornings…
  expect(bad({ early_pickup_ok: undefined }), 'a morning family must answer the 6:40 AM question').toBe(false);
  expect(bad({ direction: 'am', early_pickup_ok: undefined }), 'mornings only: still required').toBe(false);
  // …and never required of an afternoons-only family.
  expect(
    reservationSchema.safeParse(goodReservation({ direction: 'pm', early_pickup_ok: undefined })).success,
    'afternoons only: the 6:40 AM question is not asked',
  ).toBe(true);
  expect(bad({ late_run: undefined }), 'late run must be answered').toBe(false);
  expect(bad({ start_window: 'tomorrow' }), 'start window').toBe(false);
  expect(bad({ consent_contact: false }), 'consent').toBe(false);
});

/* ── the page ─────────────────────────────────────────────────────────────── */

test('/school: route formation is open — status, routes, prices and the ladder are all on the page', async ({ page }) => {
  await page.goto('/school');
  const main = page.locator('main');
  await expect(main.locator('h1')).toContainText('Daily school transport');
  await expect(main).toContainText('Now forming routes');
  await expect(main).not.toContainText(/coming soon/i);

  await expect(main).toContainText('Park Road corridor');
  await expect(main).toContainText('starting with Charlotte Catholic');
  await expect(main).toContainText('Charlotte Country Day School');
  await expect(main).toContainText(`${ROUTE_OPENS_AT_FAMILIES} families`);
  await expect(main).toContainText('Reserve a seat — no charge until your route opens.');

  // '15% off' (the published sibling discount) left this list 2026-12-15:
  // Phil ruled Scholar carries no public sibling discount, and the line came
  // off /school. The absence is pinned just below so it cannot creep back.
  for (const text of ['$575', '$625', '$375', '$1,195', '$795', '$675', '$175', '$30 per ride', '24 hours before pickup']) {
    await expect(main, text).toContainText(text);
  }
  await expect(main).not.toContainText(/sibling/i);
  await expect(main).toContainText('term reset');
  await expect(main).toContainText('written notice');
  await expect(main).toContainText(/limited availability/i);
  await expect(main.getByTestId('scholar-ladder')).toBeVisible();
  await expect(main.getByTestId('scholar-rate-card')).toHaveCount(3);
});

test('/school: the district work stays, and the standards grew from seven to ten', async ({ page }) => {
  await page.goto('/school');
  const main = page.locator('main');
  await expect(main).toContainText('School-route experience behind Scholar');
  await expect(main).toContainText('EverDriven Technologies');
  await expect(main).toContainText('Ten standards on every school ride.');
  for (const t of ['Live tracking link', 'Code-word handoff', 'Pickup and drop-off texts']) {
    await expect(main, t).toContainText(t);
  }
});

for (const route of ['/', '/school', '/pricing', '/school/household-request']) {
  test(`${route}: no insurance or coverage claim about Scholar and no start date`, async ({ page }) => {
    await page.goto(route);
    // Scope to the Scholar content: on / and /pricing other lines have their own copy.
    const scope =
      route === '/school' || route === '/school/household-request'
        ? page.locator('main')
        : route === '/'
          ? page.locator('#services a.card-tile', { hasText: 'Tassy Scholar' })
          : page.locator('.card-tile', { has: page.getByRole('heading', { name: 'Tassy Scholar' }) });
    const text = (await scope.first().innerText()) ?? '';
    if (route !== '/school') {
      expect(text, `${route} has Scholar copy to check`).toMatch(/Scholar/);
    }
    expect(text, `${route} makes a coverage claim`).not.toMatch(COVERAGE_CLAIM);
    expect(text, `${route} prints a start date`).not.toMatch(START_DATE);
    expect(text, `${route} still says coming soon`).not.toMatch(/coming soon/i);
  });
}

test('the homepage Scholar card leads with the route offer and no longer says coming soon', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('#services a.card-tile', { hasText: 'Tassy Scholar' });
  await expect(card).toContainText('Door-to-door school routes');
  await expect(card).toContainText('Park Road corridor');
  await expect(card).toContainText('Charlotte Catholic');
});

test('/pricing: the Scholar card shows the same prices as /school', async ({ page }) => {
  await page.goto('/pricing');
  const card = page.locator('.card-tile', { has: page.getByRole('heading', { name: 'Tassy Scholar' }) });
  for (const text of ['$575', '$625', '$375', '$1,195', '$795', '$675']) {
    await expect(card, text).toContainText(text);
  }
  await expect(card.locator('a[href="/school#reserve"]')).toBeVisible();
});

/* ── the form ─────────────────────────────────────────────────────────────── */

test('the reservation form keeps the consent language and the no-medical-details note', async ({ page }) => {
  await page.goto('/school');
  const form = page.getByTestId('reservation-form');
  await expect(form).toContainText('I am the parent or legal guardian');
  await expect(form).toContainText('Please do not include medical details');
  await expect(form.getByLabel('School')).toContainText('Charlotte Catholic');
  for (const s of ['Holy Trinity', 'Charlotte Country Day', 'Charlotte Latin', 'Providence Day', 'Ardrey Kell', 'Myers Park', 'Other']) {
    await expect(form.getByLabel('School'), s).toContainText(s);
  }
  // The waitlist campaign fields (Dec 3, 2026): grade band is always asked;
  // the 6:40 AM question shows for the default (round-trip) direction.
  await expect(form.getByLabel(/grade band/i)).toBeVisible();
  await expect(form.getByLabel(/6:40 AM first pickup/i)).toBeVisible();
});

test('submitting an empty reservation stays on the form and shows what is missing', async ({ page }) => {
  await page.goto('/school');
  await page.waitForTimeout(5200); // the server refuses anything faster than a person could type
  await page.getByRole('button', { name: 'Reserve my seat' }).click();
  await expect(page.getByTestId('reservation-confirmation')).toHaveCount(0);
  await expect(page.getByTestId('reservation-form').getByRole('alert')).toBeVisible();
});
