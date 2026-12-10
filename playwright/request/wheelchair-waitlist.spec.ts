import { test, expect } from '@playwright/test';
import {
  WHEELCHAIR_CONFIRM_DUPLICATE,
  WHEELCHAIR_CONFIRM_FOUNDING_TITLE,
  WHEELCHAIR_CONFIRM_TITLE,
} from '../../lib/wheelchair-waitlist';

/**
 * The wheelchair join list (Phil, 2026-12-09): /charlotte/wheelchair-transport
 * no longer takes ride requests — it collects a lead for a service that is
 * not open yet, with the first-10 founding offer decided by the database.
 *
 * The confirmation-shape tests mock the API so they can show each of the
 * three answers the route can give (founding, standard, duplicate) without
 * a database. The validation tests use the real route on the 3941 rig:
 * schema failures are answered before any storage is touched. The one
 * DB-backed case skips without Supabase secrets, like the household specs.
 */

const PAGE = '/charlotte/wheelchair-transport';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const dbConfigured = Boolean(SUPABASE_URL && SERVICE_KEY);

function validPayload(over: Record<string, unknown> = {}) {
  return {
    contact_name: 'Dana Reed',
    rider_relation: 'family',
    email: 'dana@pw-wav.invalid',
    phone: '704-555-0188',
    pickup_zip: '28214',
    chair_type: 'power',
    ride_needs: ['dialysis'],
    frequency: 'several_per_week',
    extra_notes: null,
    consent_contact: true,
    hp_token: '',
    elapsedMs: 20_000,
    ...over,
  };
}

async function fillForm(page: import('@playwright/test').Page) {
  await page.locator('#wcw-name').fill('Dana Reed');
  await page.locator('#wcw-email').fill('dana@pw-wav.invalid');
  await page.locator('#wcw-zip').fill('28214');
  await page.locator('#wcw-need-dialysis').check();
  await page.locator('#wcw-consent').check();
}

/**
 * Click the form's submit button. The wheelchair page is long and its
 * self-hosted fonts settle late, which shifts the form's layout while a
 * click is waiting for the button to be "stable" — under a cold server
 * that wait can eat the whole test timeout. Scroll first and let the
 * fonts land, so the click starts from a settled page.
 */
async function submitForm(page: import('@playwright/test').Page) {
  const submit = page
    .getByTestId('wheelchair-waitlist-form')
    .getByRole('button', { name: 'Join the list' });
  await submit.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  await submit.click();
}

test.describe('the join list form', () => {
  test('the form renders at #join-list', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('#join-list')).toBeVisible();
    await expect(page.getByTestId('wheelchair-waitlist-form')).toBeVisible();
    await expect(page.getByTestId('wheelchair-not-open')).toBeVisible();
  });

  test('the honeypot is on the form, off-screen', async ({ page }) => {
    await page.goto(PAGE);
    const hp = page.locator('#wcw-hp');
    await expect(hp).toHaveCount(1);
    // Off-screen, not display:none (the Winnie technique): the field is
    // rendered but parked 10,000px to the left, so its box ends off-canvas.
    const box = await hp.boundingBox();
    expect(box, 'the honeypot has a box').not.toBeNull();
    expect(box!.x + box!.width, 'the honeypot sits entirely off-screen').toBeLessThanOrEqual(0);
  });

  test('a blank submit lists the field errors', async ({ page }) => {
    await page.goto(PAGE);
    // The route discards anything submitted in under 3 seconds as a bot;
    // a person reading the form takes longer than that.
    await page.waitForTimeout(3_200);
    await submitForm(page);
    await expect(page.getByText('Please add your name')).toBeVisible();
    await expect(page.getByText('Please check the email address')).toBeVisible();
    await expect(page.getByText('Please add the 5-digit ZIP code for pickup')).toBeVisible();
  });

  test('a bad ZIP gets a 400 from the route', async ({ request }) => {
    const res = await request.post('/api/wheelchair-waitlist', {
      data: validPayload({ pickup_zip: '2820' }),
    });
    expect(res.status()).toBe(400);
    const json = await res.json();
    expect(json.ok).toBe(false);
    expect(json.fieldErrors?.pickup_zip).toBeTruthy();
  });
});

test.describe('the three confirmations (mocked route)', () => {
  async function mockAndJoin(
    page: import('@playwright/test').Page,
    responseBody: Record<string, unknown>,
  ) {
    await page.route('**/api/wheelchair-waitlist', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(responseBody),
      });
    });
    await page.goto(PAGE);
    await fillForm(page);
    await submitForm(page);
    return page.getByTestId('wheelchair-waitlist-confirmation');
  }

  test('a founding joiner sees the first-10 confirmation', async ({ page }) => {
    const box = await mockAndJoin(page, {
      ok: true,
      id: '00000000-0000-4000-8000-000000000001',
      status: 'waitlist',
      founding: true,
    });
    await expect(box).toBeVisible();
    await expect(box).toContainText(WHEELCHAIR_CONFIRM_FOUNDING_TITLE);
    await expect(box).toContainText('not a booking');
  });

  test('a standard joiner sees the standard confirmation', async ({ page }) => {
    const box = await mockAndJoin(page, {
      ok: true,
      id: '00000000-0000-4000-8000-000000000002',
      status: 'waitlist',
      founding: false,
    });
    await expect(box).toBeVisible();
    await expect(box).toContainText(WHEELCHAIR_CONFIRM_TITLE);
    await expect(box).toContainText('The first 10 places with 5% off were already taken');
  });

  test('a duplicate join sees the duplicate line', async ({ page }) => {
    const box = await mockAndJoin(page, { ok: true, id: null, status: 'already_on_list' });
    await expect(box).toBeVisible();
    await expect(box).toContainText(WHEELCHAIR_CONFIRM_DUPLICATE);
  });
});

test.describe('phone width', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('the page has no horizontal overflow at 360px', async ({ page }) => {
    await page.goto(PAGE);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe('stored rows (needs a database)', () => {
  test('a plus-tag test email is stored as test data and never takes a founding place', async ({
    request,
  }) => {
    test.skip(!dbConfigured, 'needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY');
    const email = `pw-wav+test-${Date.now()}@example.invalid`;

    const res = await request.post('/api/wheelchair-waitlist', {
      data: validPayload({ email }),
    });
    expect(res.status(), await res.text()).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.founding, 'a test row is never a founding joiner').toBe(false);

    const rowsRes = await request.get(
      `${SUPABASE_URL}/rest/v1/wheelchair_waitlist?email=eq.${encodeURIComponent(email)}&select=*`,
      { headers: { apikey: SERVICE_KEY!, Authorization: `Bearer ${SERVICE_KEY!}` } },
    );
    expect(rowsRes.ok()).toBeTruthy();
    const rows = (await rowsRes.json()) as Record<string, unknown>[];
    expect(rows.length).toBe(1);
    expect(rows[0].is_test_data).toBe(true);
    expect(rows[0].founding_offer).toBe(false);
    expect(rows[0].founding_pct).toBe(0);
  });
});
