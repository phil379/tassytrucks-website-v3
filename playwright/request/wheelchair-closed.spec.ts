import { test, expect, type APIRequestContext } from '@playwright/test';
import { fillWhen } from '../support/when';
import { PLACES, stubPlaces } from '../support/maps-stub';
import {
  WHEELCHAIR_CLOSED_LINE,
  WHEELCHAIR_FORM_CLOSED_ERROR,
  WHEELCHAIR_JOIN_HREF,
  WHEELCHAIR_POWER_ERROR,
} from '../../lib/wheelchair-waitlist';

/**
 * Wheelchair rides are CLOSED; the transfer door is open (Phil, 2026-12-09 — Spec 2).
 *
 * "Stays in the chair" (mobility 'wheelchair') gets the closed panel on the
 * form and a 400 from the API, on every line. "Can move to a vehicle seat
 * unaided" (mobility 'wheelchair_transfer') books on the Care card at the
 * Care price — unless the chair is a power chair or scooter, which cannot
 * fold into an SUV and is refused with the join-list message.
 *
 * Runs on the 3947 rig (playwright.config.ts): an in-memory Supabase on 3946.
 */
test.use({ baseURL: 'http://localhost:3947', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const STUB_DB = 'http://127.0.0.1:3946';
const unique = (tag: string) => `pw-wclose-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e5)}@example.invalid`;

type Row = Record<string, unknown>;
async function rowFor(api: APIRequestContext, email: string): Promise<Row | undefined> {
  const rows = (await (await api.get(`${STUB_DB}/__rows/trip_requests`)).json()) as Row[];
  return rows.find((r) => r.contact_email === email);
}

function whenValue() {
  const d = new Date(Date.now() + 3 * 86_400_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T10:00`;
}

function payload(over: Record<string, unknown> = {}) {
  return {
    serviceLine: 'care',
    mobility: 'wheelchair',
    pickupAddress: '1220 Tourmaline Rd, Charlotte, NC 28213',
    dropoffAddress: '3106 Aransas Rd, Charlotte, NC 28208',
    pickupPlaceId: PLACES.tourmaline.placeId,
    pickupLat: PLACES.tourmaline.lat,
    pickupLng: PLACES.tourmaline.lng,
    dropoffPlaceId: PLACES.aransas.placeId,
    dropoffLat: PLACES.aransas.lat,
    dropoffLng: PLACES.aransas.lng,
    requestedAt: whenValue(),
    returnTrip: false,
    passengers: 1,
    contactFirstName: 'Pat',
    contactLastName: 'Tester',
    contactPhone: '7045550142',
    contactEmail: unique('api'),
    preferredContact: 'phone',
    estimateShown: false,
    tripDetails: { rider_is: 'self', assistance: 'door', wheelchair_type: 'manual', wheelchair_boarding: 'stays' },
    hp_token: '',
    elapsedMs: 20_000,
    ...over,
  };
}

test.describe('the API refusal', () => {
  test('mobility=wheelchair is refused with the closed error, on every passenger line', async ({ request }) => {
    for (const line of ['care', 'recovery', 'concierge']) {
      const details =
        line === 'care'
          ? { rider_is: 'self', assistance: 'door', wheelchair_type: 'manual', wheelchair_boarding: 'stays' }
          : line === 'recovery'
            ? { patient_is: 'self', responsible_adult: 'me', support_to_car: 'wheelchair' }
            : { occasion: 'airport' };
      const res = await request.post('/api/trip-request', {
        data: payload({ serviceLine: line, contactEmail: unique(line), tripDetails: details }),
      });
      expect(res.status(), await res.text()).toBe(400);
      const json = await res.json();
      expect(json.ok).toBe(false);
      expect(json.fieldErrors.mobility).toBe(WHEELCHAIR_FORM_CLOSED_ERROR);
    }
  });

  test('a power chair or scooter on the transfer option is refused with the power error', async ({ request }) => {
    for (const chair of ['power', 'scooter']) {
      const res = await request.post('/api/trip-request', {
        data: payload({
          mobility: 'wheelchair_transfer',
          contactEmail: unique(chair),
          tripDetails: { rider_is: 'self', assistance: 'door', wheelchair_type: chair },
        }),
      });
      expect(res.status(), await res.text()).toBe(400);
      const json = await res.json();
      expect(json.fieldErrors['details.wheelchair_type']).toBe(WHEELCHAIR_POWER_ERROR);
    }
  });

  test('a manual chair on the transfer option books, stored as wheelchair_transfer at the Care price', async ({ request }) => {
    const transferEmail = unique('transfer');
    const res = await request.post('/api/trip-request', {
      data: payload({
        mobility: 'wheelchair_transfer',
        contactEmail: transferEmail,
        tripDetails: { rider_is: 'self', assistance: 'door', wheelchair_type: 'manual' },
      }),
    });
    expect(res.status(), await res.text()).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);

    const row = (await rowFor(request, transferEmail))!;
    expect(row.mobility).toBe('wheelchair_transfer');

    // The same trip as an ambulatory ride: the stored price must match the
    // Care card exactly — the transfer value never reaches the WAV card.
    const controlEmail = unique('control');
    const control = await request.post('/api/trip-request', {
      data: payload({
        mobility: 'ambulatory',
        contactEmail: controlEmail,
        tripDetails: { rider_is: 'self', assistance: 'door' },
      }),
    });
    expect(control.status(), await control.text()).toBe(200);
    const controlRow = (await rowFor(request, controlEmail))!;
    expect(row.estimate_low_cents).toBe(controlRow.estimate_low_cents);
    expect(row.estimate_high_cents).toBe(controlRow.estimate_high_cents);
  });
});

test.describe('the form', () => {
  test('the deep link lands on the closed panel: no chair questions, no estimate, submit disabled', async ({ page }) => {
    await stubPlaces(page);
    await page.goto('/request?service=care&mobility=wheelchair');
    await expect(page.locator('#mobility')).toHaveValue('wheelchair');

    const panel = page.getByTestId('wheelchair-closed-panel');
    await expect(panel).toBeVisible();
    await expect(panel).toContainText(WHEELCHAIR_CLOSED_LINE);
    await expect(panel.getByRole('link', { name: /join the wheelchair list/i })).toHaveAttribute('href', WHEELCHAIR_JOIN_HREF);

    await expect(page.locator('#details-wheelchair_type')).toHaveCount(0);
    await expect(page.locator('#details-wheelchair_boarding')).toHaveCount(0);
    await expect(page.getByTestId('trip-estimate')).toHaveCount(0);
    await expect(page.locator('form button[type=submit]')).toBeDisabled();
  });

  test('choosing the transfer option hides the panel and prices on the Care card', async ({ page }) => {
    await stubPlaces(page);
    await page.goto('/request?service=care&mobility=wheelchair');
    await expect(page.getByTestId('wheelchair-closed-panel')).toBeVisible();

    await page.locator('#mobility').selectOption('wheelchair_transfer');
    await expect(page.getByTestId('wheelchair-closed-panel')).toHaveCount(0);
    await expect(page.locator('#details-wheelchair_type')).toBeVisible();
    await expect(page.locator('#details-wheelchair_boarding')).toHaveCount(0);
    await expect(page.locator('form button[type=submit]')).toBeEnabled();

    await page.locator('#pickupAddress').tap();
    await page.locator('#pickupAddress').pressSequentially('1220 Tourmaline');
    await page.getByRole('option', { name: /1220 Tourmaline Rd/ }).tap();
    await page.locator('#dropoffAddress').tap();
    await page.locator('#dropoffAddress').pressSequentially('3106 Aransas');
    await page.getByRole('option', { name: /3106 Aransas Rd/ }).tap();

    const estimate = page.getByTestId('trip-estimate');
    await expect(estimate).toContainText('Tassy Care');
    await expect(estimate).not.toContainText('Tassy Care WAV');
    await expect(estimate).toContainText('$');
  });

  test('a transfer booking submitted in the form is stored as wheelchair_transfer', async ({ page, request }) => {
    await stubPlaces(page);
    const email = unique('ui');
    await page.goto('/request?service=care&mobility=wheelchair_transfer');
    await page.locator('#pickupAddress').tap();
    await page.locator('#pickupAddress').pressSequentially('1220 Tourmaline');
    await page.getByRole('option', { name: /1220 Tourmaline Rd/ }).tap();
    await page.locator('#dropoffAddress').tap();
    await page.locator('#dropoffAddress').pressSequentially('3106 Aransas');
    await page.getByRole('option', { name: /3106 Aransas Rd/ }).tap();
    await fillWhen(page, whenValue());
    await page.locator('#details-rider_is').selectOption('self');
    await page.locator('#details-assistance').selectOption('door');
    await page.locator('#details-wheelchair_type').selectOption('manual');
    await page.locator('#careIntake-dob').fill('1950-03-02');
    await page.locator('#contactFirstName').fill('Pat');
    await page.locator('#contactLastName').fill('Tester');
    await page.locator('#contactPhone').fill('7045550142');
    await page.locator('#contactEmail').fill(email);
    await page.waitForTimeout(3_200); // the form discards a submit that arrives under 3 seconds after it rendered
    await page.locator('form button[type=submit]').tap();

    await expect(page.getByRole('heading', { name: 'Request received' })).toBeVisible();
    expect(((await rowFor(request, email))!).mobility).toBe('wheelchair_transfer');
  });

  test('the /pricing wheelchair button goes to the join list', async ({ page }) => {
    await page.goto('/pricing');
    const cta = page.getByRole('link', { name: 'Join the wheelchair list' });
    await expect(cta).toHaveAttribute('href', WHEELCHAIR_JOIN_HREF);
  });
});

test.describe('small screens', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('no horizontal overflow at 360px with the closed panel open', async ({ page }) => {
    await stubPlaces(page);
    await page.goto('/request?service=care&mobility=wheelchair');
    await expect(page.getByTestId('wheelchair-closed-panel')).toBeVisible();
    const overflow = await page.evaluate(() => {
      const el = document.documentElement;
      return el.scrollWidth - el.clientWidth;
    });
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
