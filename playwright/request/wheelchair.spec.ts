import { test, expect, type APIRequestContext } from '@playwright/test';
import { PLACES, stubPlaces } from '../support/maps-stub';
import { WHEELCHAIR_FORM_CLOSED_ERROR } from '../../lib/wheelchair-waitlist';

/**
 * Wheelchair rides with the Tassy Care WAV switch (lib/wav.ts, NEXT_PUBLIC_WAV_LIVE) OFF, which is
 * how CI builds the app and how production runs today.
 *
 * UPDATED 2026-12-09 (Spec 2): the switch still changes no price or booking
 * behaviour — but stays-in-chair rides are now CLOSED outright
 * (lib/wheelchair-waitlist.ts, wheelchairRidesOpen()). The WAV card still
 * prices nothing: the API refuses mobility 'wheelchair' and the form shows
 * the closed panel. The transfer door ('wheelchair_transfer', Care card)
 * is covered by playwright/request/wheelchair-closed.spec.ts. The ON state
 * of the wav switch is covered by scripts/test-wav-switch.ts, because the
 * flag is read at build time and this rig is built once.
 *
 * Runs on the 3947 rig (playwright.config.ts): an in-memory Supabase on 3946.
 */
test.skip(process.env.NEXT_PUBLIC_WAV_LIVE === 'true', 'built with the WAV switch on: see scripts/test-wav-switch.ts');
test.use({ baseURL: 'http://localhost:3947', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const STUB_DB = 'http://127.0.0.1:3946';
const unique = (tag: string) => `pw-wav-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e5)}@example.invalid`;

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

const DETAILS: Record<string, Record<string, string>> = {
  care: { rider_is: 'self', assistance: 'door', wheelchair_type: 'manual', wheelchair_boarding: 'stays' },
  recovery: { patient_is: 'self', responsible_adult: 'me', support_to_car: 'wheelchair' },
  concierge: { occasion: 'airport' },
};

function payload(serviceLine: string, email: string) {
  return {
    serviceLine,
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
    contactEmail: email,
    preferredContact: 'phone',
    estimateShown: false,
    tripDetails: DETAILS[serviceLine],
    hp_token: '',
    elapsedMs: 20_000,
  };
}

test.describe('switch OFF + rides closed (today): stays-in-chair is refused', () => {
  for (const line of ['care', 'recovery', 'concierge']) {
    test(`${line}: the API refuses the booking and stores nothing`, async ({ request }) => {
      const email = unique(line);
      const res = await request.post('/api/trip-request', { data: payload(line, email) });
      expect(res.status(), await res.text()).toBe(400);
      const json = await res.json();
      expect(json.ok).toBe(false);
      expect(json.fieldErrors.mobility).toBe(WHEELCHAIR_FORM_CLOSED_ERROR);
      expect(await rowFor(request, email)).toBeUndefined();
    });
  }

  test('the form shows the closed panel, not a WAV price', async ({ page }) => {
    await stubPlaces(page);
    await page.goto('/request?service=care&mobility=wheelchair');
    await expect(page.locator('#mobility')).toHaveValue('wheelchair');
    await expect(page.getByTestId('wheelchair-closed-panel')).toBeVisible();
    await expect(page.getByTestId('trip-estimate')).toHaveCount(0);
    await expect(page.getByTestId('wav-book-and-pay')).toHaveCount(0);
    await expect(page.locator('form button[type=submit]')).toBeDisabled();
  });

  test('no page carries an ON-only "priced or bookable" wheelchair sentence', async ({ request }) => {
    const ON_ONLY = [/book at this price/i, /price is on our pricing page/i, /standard booking, not a special request/i, /we send a payment link/i];
    for (const path of ['/accessibility', '/partners', '/pricing', '/charlotte/wheelchair-transport', '/nemt', '/request?service=care&mobility=wheelchair']) {
      const html = await (await request.get(path)).text();
      for (const re of ON_ONLY) expect(html, `${path} ${re}`).not.toMatch(re);
    }
    // The wheelchair price table is still the Care WAV card, as on main.
    const pricing = await (await request.get('/pricing')).text();
    expect(pricing).toContain('$109');
  });
});
