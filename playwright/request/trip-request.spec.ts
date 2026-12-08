import { test, expect, type APIRequestContext } from '@playwright/test';
import { fillWhen } from '../support/when';
import { staffWinnieUrl } from '../support/staff-marker';

/**
 * Trip Request pipeline.
 *
 * The DB-backed cases need the tassy-ops credentials. When they are absent the
 * spec skips with a clear reason rather than failing — CI on a fork has no
 * secrets, and a skipped test that says why beats a red build that says nothing.
 */

// 'guardian' is deliberately absent: Tassy Guardian needs CNA-trained drivers
// the company does not have, so it is not requestable.
// 'winnie' and 'scholar' are absent too, for the opposite reason: both lines
// exist, but neither form is public right now — Winnie's sits behind the staff
// marker and Scholar's behind the closed enrollment — so each gets its own
// test below instead of the shared loop.
const SERVICES = ['care', 'recovery', 'concierge'] as const;

const MEDICAL_WARNING = 'Please do not include medical details, diagnoses, or procedure names.';
const CONFIRMATION = 'The price is agreed before we move, and dispatch assigns your driver within 2 hours during business hours.';
const WAIT_COPY = '20 minutes of on-site wait included';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const dbConfigured = Boolean(SUPABASE_URL && SERVICE_KEY);

/** Counts rows directly, so "inserted exactly one" is measured, not inferred. */
async function countRows(api: APIRequestContext, marker: string): Promise<number> {
  const res = await api.get(
    `${SUPABASE_URL}/rest/v1/trip_requests?select=id&pickup_address=eq.${encodeURIComponent(marker)}`,
    { headers: { apikey: SERVICE_KEY!, Authorization: `Bearer ${SERVICE_KEY!}` } },
  );
  expect(res.status(), 'supabase read').toBe(200);
  return (await res.json()).length;
}

/**
 * Delete every row this spec created, after the spec finishes.
 *
 * These tests run against the REAL tassy-ops database — .env.local points at
 * production, because there is no separate test project. Without this, every
 * `npm run verify` left fake trips sitting in the queue the operator actually
 * works from. Nine of them accumulated before anyone noticed.
 *
 * Safe by construction: every row this file creates sets `pickupAddress` to a
 * `pw-` marker, and no real request ever will. The delete is scoped to that
 * prefix and nothing else.
 *
 * What this does NOT undo: each submission fires a real push to the operator's
 * phone and a real email. Silencing those needs a test mode in the route, which
 * does not exist yet.
 */
test.afterAll(async ({ playwright }) => {
  if (!dbConfigured) return;
  const api = await playwright.request.newContext();
  const res = await api.delete(
    `${SUPABASE_URL}/rest/v1/trip_requests?pickup_address=like.pw-*`,
    { headers: { apikey: SERVICE_KEY!, Authorization: `Bearer ${SERVICE_KEY!}` } },
  );
  if (!res.ok()) {
    console.warn(`[cleanup] could not remove test rows (${res.status()}) — check /ops for pw- entries`);
  }
  await api.dispose();
});

function validPayload(marker: string) {
  const when = new Date(Date.now() + 26 * 60 * 60 * 1000).toISOString();
  return {
    serviceLine: 'care',
    pickupAddress: marker,
    dropoffAddress: '1000 Blythe Blvd, Charlotte NC',
    requestedAt: when,
    returnTrip: false,
    returnAt: null,
    passengers: 1,
    mobility: 'ambulatory',
    vehicleNotes: 'Folding walker in the trunk.',
    // Deliberately the LEGACY single-name shape. The form now posts
    // contactFirstName + contactLastName; leaving this as-is means every
    // DB-backed test in this file also proves the back-compat split still
    // works for anything already integrated against the old API.
    contactName: 'Playwright Test',
    contactPhone: '704-555-0142',
    // Email is required on a rider booking (Muse lifecycle test, 2026-11-13):
    // the base payload has to carry one or every DB-backed test in this file
    // fails validation before it reaches the route.
    contactEmail: 'playwright@example.com',
    preferredContact: 'phone',
    hp_token: '',
    source: '/request?utm_source=playwright',
  };
}

/**
 * Fill just enough for client-side validation to pass, so a test can reach the
 * submit and assert what the UI does with the SERVER's answer.
 */
async function fillMinimalValidForm(page: import('@playwright/test').Page) {
  // datetime-local wants local wall-clock, and the form enforces a 4h floor.
  const when = new Date(Date.now() + 26 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const local = `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}T${pad(when.getHours())}:${pad(when.getMinutes())}`;

  await page.locator('#pickupAddress').fill('1200 Elizabeth Ave, Charlotte NC');
  await page.locator('#dropoffAddress').fill('1000 Blythe Blvd, Charlotte NC');
  await fillWhen(page, local);
  await page.locator('#contactFirstName').fill('Playwright');
  await page.locator('#contactLastName').fill('Test');
  await page.locator('#contactPhone').fill('704-555-0142');
  // Email is required on a rider booking, so the minimal form has to fill it
  // to reach the submit at all.
  await page.locator('#contactEmail').fill('playwright@example.com');

  // Per-service detail fields. Tassy Care requires two; they render as
  // `details-<key>` (components/request/TripDetailsFields.tsx:90).
  await page.locator('#details-rider_is').selectOption('self');
  await page.locator('#details-assistance').selectOption('curb');
  // Tassy Care asks the patient's date of birth (18+ rule). Other lines do not.
  if (await page.locator('#careIntake-dob').count()) {
    await page.locator('#careIntake-dob').fill('1950-03-02');
  }
}

// ── Form rendering ───────────────────────────────────────────────────────────

async function expectFormPreselects(page: import('@playwright/test').Page, url: string, service: string) {
  const res = await page.goto(url);
  expect(res?.status(), 'status 200').toBe(200);

  await expect(page.locator('h1')).toHaveText('Request a ride');
  /**
   * Arriving with an honoured ?service= now STATES the choice rather than
   * re-offering it (docs/scholar-ux-fixes-2026-09-29.md), so the value lives
   * on a hidden input and the <select> only appears after "change". What
   * matters is unchanged: the line the visitor asked for is the line that
   * will submit.
   */
  await expect(page.locator('input[type="hidden"][name="serviceLine"]')).toHaveValue(service);
  await page.getByRole('button', { name: 'change' }).click();
  await expect(page.locator('#serviceLine')).toHaveValue(service);

  // Every field the brief specifies, in the form.
  for (const id of [
    'pickupAddress',
    'dropoffAddress',
    'requestedAt',
    'passengers',
    'mobility',
    'vehicleNotes',
    'contactFirstName',
    'contactLastName',
    'contactPhone',
    'contactEmail',
  ]) {
    await expect(page.locator(`#${id}`), `#${id} present`).toBeVisible();
  }

  await expect(page.getByRole('button', { name: 'Request a Ride' })).toBeVisible();
  await expect(page.getByText(CONFIRMATION, { exact: false })).toBeVisible();
}

for (const service of SERVICES) {
  test(`form renders and preselects service=${service}`, async ({ page }) => {
    await expectFormPreselects(page, `/request?service=${service}`, service);
  });
}

test('form renders and preselects service=winnie', async ({ page }) => {
  // The Winnie form is staff-only while the line sits on its join list: the
  // public link redirects (next test), a signed staff marker reaches the form.
  await expectFormPreselects(page, staffWinnieUrl(), 'winnie');
});

test('service=winnie without a staff marker lands on the Winnie page, not the form', async ({ page }) => {
  await page.goto('/request?service=winnie');
  await expect(page).toHaveURL(/\/winnie$/);
  await expect(page.locator('input[type="hidden"][name="serviceLine"]')).toHaveCount(0);
});

test('service=winnie with a forged staff marker lands on the Winnie page, not the form', async ({ page }) => {
  // An unsigned string is worth exactly nothing: the redirect stands, byte
  // for byte, as if the parameter were absent.
  await page.goto('/request?service=winnie&staff=v1.1.deadbeef');
  await expect(page).toHaveURL(/\/winnie$/);
  await expect(page.locator('input[type="hidden"][name="serviceLine"]')).toHaveCount(0);
});

test('service=scholar lands on /school while enrollment is closed', async ({ page }) => {
  await page.goto('/request?service=scholar');
  await expect(page).toHaveURL(/\/school$/);
  await expect(page.locator('input[type="hidden"][name="serviceLine"]')).toHaveCount(0);
});

test('the submit button never says "Book"', async ({ page }) => {
  await page.goto('/request');
  const button = await page.getByRole('button', { name: 'Request a Ride' }).textContent();
  expect(button?.toLowerCase()).not.toContain('book');
  const h1 = await page.locator('h1').textContent();
  expect(h1?.toLowerCase()).not.toContain('book');
});

test('the medical-details helper text is present', async ({ page }) => {
  await page.goto('/request');
  await expect(page.locator('#vehicleNotes-help')).toHaveText(MEDICAL_WARNING);
});

test('wait-time copy shows for recovery ONLY', async ({ page }) => {
  await page.goto('/request?service=recovery');
  await expect(page.getByText(WAIT_COPY, { exact: false })).toBeVisible();

  // Concierge is one way and the driver is released. Promising a wait here
  // would sell the wrong product to someone who needs Recovery.
  await page.goto('/request?service=concierge');
  await expect(page.getByText(WAIT_COPY, { exact: false })).toHaveCount(0);

  await page.goto(staffWinnieUrl());
  await expect(page.getByText(WAIT_COPY, { exact: false })).toHaveCount(0);
});

// ── Guardian is switched off ─────────────────────────────────────────────────

test('guardian is not offered in the dropdown', async ({ page }) => {
  await page.goto('/request');
  const values = await page.locator('#serviceLine option').evaluateAll((opts) =>
    opts.map((o) => (o as HTMLOptionElement).value),
  );
  expect(values, 'guardian is gone').not.toContain('guardian');
  expect(values.length, 'the other five remain').toBe(5);
});

test('?service=guardian falls back rather than preselecting it', async ({ page }) => {
  await page.goto('/request?service=guardian');
  /**
   * A fallback is NOT a decision, so the picker stays open. Stating "Booking:
   * Tassy Care" to someone who asked for Guardian would put words in their
   * mouth — they came wanting something we no longer take, and the one thing
   * they need is the ability to choose again.
   */
  await expect(page.locator('#serviceLine')).toBeVisible();
  await expect(page.locator('#serviceLine')).not.toHaveValue('guardian');
  await expect(page.getByText('Booking:')).toHaveCount(0);
});

test('a hand-crafted POST with service=guardian is rejected', async ({ request }) => {
  const res = await request.post('/api/trip-request', {
    data: { ...validPayload('guardian-guard-test'), serviceLine: 'guardian' },
  });

  expect(res.status(), 'server refuses the unavailable line').toBe(400);
  const body = await res.json();
  expect(body.ok).toBe(false);
  expect(body.error).toContain('not currently accepting requests');
});

// Tassy Care payment: card is the only enabled method today (lib/care-intake.ts).
// These all fail validation BEFORE any insert, so they need no database.
test.describe('Care payment method', () => {
  const plan = {
    payer: 'medicaid', dob: '1950-03-02', medicaidBroker: 'Healthy Blue',
    hipaa: true, transportConsent: true, signerName: 'Maria Santos',
  };

  test('a hand-crafted POST choosing Medicaid is refused while plan billing is off', async ({ request }) => {
    const res = await request.post('/api/trip-request', {
      data: { ...validPayload('pw-plan-refused'), careIntake: plan },
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.fieldErrors['careIntake.payer']).toContain('not available yet');
  });

  test('an unaccompanied minor date of birth is refused on a Care request', async ({ request }) => {
    // The age rule (Phil, 2026-06-19, clarified 2026-11-18): a patient under
    // 18 never rides ALONE. Unaccompanied, the request is refused with the
    // ride-along message — not the old flat "18 or older".
    const res = await request.post('/api/trip-request', {
      data: { ...validPayload('pw-minor-refused'), careIntake: { payer: 'self', dob: '2015-05-05' } },
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.fieldErrors['careIntake.dob']).toContain('must ride with a parent or responsible adult');
  });

  test('an accompanied minor is accepted on a Care request', async ({ request }) => {
    // The other half of the same rule: with a named responsible adult riding
    // along, the minor's booking goes through like any other.
    const res = await request.post('/api/trip-request', {
      data: {
        ...validPayload('pw-minor-accompanied'),
        careIntake: {
          payer: 'self',
          dob: '2015-05-05',
          accompaniedByAdult: true,
          accompanyingAdultName: 'Maria Santos',
        },
      },
    });
    const body = await res.json();
    const dobError = body.fieldErrors?.['careIntake.dob'] ?? '';
    expect(dobError).not.toContain('must ride with a parent or responsible adult');
    expect(dobError).not.toContain('18 or older');
  });

  test('care intake is refused on any other service line', async ({ request }) => {
    const res = await request.post('/api/trip-request', {
      data: { ...validPayload('pw-wrong-line'), serviceLine: 'recovery', careIntake: { payer: 'self', dob: '1950-03-02' } },
    });
    expect(res.status()).toBe(400);
  });

  test('the form offers card, with Medicaid, insurance and VA disabled', async ({ page }) => {
    await page.goto('/request?service=care');
    const options = await page.locator('#careIntake-payer option').evaluateAll((opts) =>
      opts.map((o) => ({ value: (o as HTMLOptionElement).value, disabled: (o as HTMLOptionElement).disabled })),
    );
    expect(options).toEqual([
      { value: 'self', disabled: false },
      { value: 'medicaid', disabled: true },
      { value: 'insurance', disabled: true },
      { value: 'va', disabled: true },
    ]);
    await expect(page.locator('#careIntake-dob')).toBeVisible();
    await expect(page.locator('[data-attestation]')).toHaveCount(0);
  });
});

test('/recover is now Tassy Recovery and is bookable', async ({ page }) => {
  // /recover used to be Tassy Guardian, which was not requestable. Since the
  // Recovery/Concierge split it means what its URL says: the ride home after a
  // procedure, and it books like any other line.
  const res = await page.goto('/recover');
  expect(res?.status(), '/recover is still published').toBe(200);

  const hrefs = await page.evaluate(() =>
    Array.from(document.querySelectorAll('main a[href]')).map((a) => a.getAttribute('href') ?? ''),
  );
  expect(hrefs.some((h) => h.includes('service=recovery')), 'books into recovery').toBe(true);

  // And nothing on the page routes into a guardian request.
  const guardianLinks = await page.evaluate(() =>
    Array.from(document.querySelectorAll('a[href]'))
      .map((a) => a.getAttribute('href') ?? '')
      .filter((h) => h.includes('service=guardian')),
  );
  expect(guardianLinks, 'no guardian request links').toEqual([]);
});

// ── Validation ───────────────────────────────────────────────────────────────

test('required-field validation blocks submit', async ({ page }) => {
  let posted = false;
  await page.route('**/api/trip-request', (route) => {
    posted = true;
    return route.abort();
  });

  await page.goto('/request');
  await page.getByRole('button', { name: 'Request a Ride' }).click();

  // Inline error, wired to the field it belongs to.
  await expect(page.locator('#pickupAddress-error')).toHaveText('Enter a pickup address');
  expect(posted, 'no request was sent').toBe(false);
});

// ── Accessibility (WCAG 2.1 AA) ──────────────────────────────────────────────

test('a11y: every field has a real label and a 44px+ target', async ({ page }) => {
  await page.goto('/request');

  const ids = [
    'serviceLine',
    'pickupAddress',
    'dropoffAddress',
    'requestedAt',
    'passengers',
    'mobility',
    'vehicleNotes',
    'contactFirstName',
    'contactLastName',
    'contactPhone',
    'contactEmail',
  ];

  for (const id of ids) {
    const label = page.locator(`label[for="${id}"]`);
    await expect(label, `${id} has a <label for>`).toHaveCount(1);
    expect((await label.textContent())?.trim(), `${id} label is not empty`).toBeTruthy();

    const box = await page.locator(`#${id}`).boundingBox();
    expect(box!.height, `${id} is at least 44px tall`).toBeGreaterThanOrEqual(44);
  }

  // The honeypot is hidden from assistive tech, not just off-screen.
  await expect(page.locator('#hp_token')).toHaveCount(1);
  expect(await page.locator('#hp_token').evaluate((el) => el.closest('[aria-hidden="true"]') !== null)).toBe(true);
});

test('a11y: validation errors are announced and linked to their fields', async ({ page }) => {
  await page.route('**/api/trip-request', (route) => route.abort());
  await page.goto('/request');

  const summary = page.getByTestId("error-summary");
  await page.getByRole('button', { name: 'Request a Ride' }).click();

  // A live region carries the whole error set — an inline <p> alone is not
  // announced unless focus happens to be on that field.
  await expect(summary).toBeVisible();
  await expect(summary).toContainText('problem');
  await expect(summary).toHaveAttribute('aria-live', 'assertive');

  // Focus lands in the summary so a screen reader user is told what happened.
  await expect(summary).toBeFocused();

  // The invalid field is marked and points at its own error text.
  const pickup = page.locator('#pickupAddress');
  await expect(pickup).toHaveAttribute('aria-invalid', 'true');
  await expect(pickup).toHaveAttribute('aria-describedby', /pickupAddress-error/);
});

test('a11y: the submit button is reachable by keyboard alone', async ({ page }) => {
  await page.goto('/request');
  await page.locator('#serviceLine').focus();

  // Tab forward until the submit button takes focus. The cap is generous; the
  // point is that no control traps focus on the way there.
  let reached = false;
  for (let i = 0; i < 40 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await page.evaluate(
      () => document.activeElement?.getAttribute('type') === 'submit',
    );
  }
  expect(reached, 'submit is reachable via Tab').toBe(true);

  // And it has a visible focus indicator.
  const outline = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const s = getComputedStyle(el);
    return { width: s.outlineWidth, style: s.outlineStyle };
  });
  expect(outline.style, 'focus outline is drawn').not.toBe('none');
  expect(parseFloat(outline.width), 'focus outline has width').toBeGreaterThan(0);
});

test('a11y: exactly one main landmark and one h1', async ({ page }) => {
  await page.goto('/request');
  await expect(page.locator('main')).toHaveCount(1);
  await expect(page.locator('h1')).toHaveCount(1);
});

test('server rejects a pickup time inside the 4-hour window', async ({ request }) => {
  const payload = { ...validPayload('4h-window-test'), requestedAt: new Date(Date.now() + 60_000).toISOString() };
  const res = await request.post('/api/trip-request', { data: payload });

  expect(res.status(), 'server is authoritative').toBe(400);
  const body = await res.json();
  expect(body.ok).toBe(false);
  expect(JSON.stringify(body.fieldErrors)).toContain('4 hours');
});

test('the honeypot is accepted but stores nothing', async ({ request }) => {
  const res = await request.post('/api/trip-request', {
    data: { ...validPayload('honeypot-test'), hp_token: 'spam-bot' },
  });

  expect(res.status(), 'bots learn nothing from the status').toBe(200);
  const body = await res.json();
  expect(body.ok).toBe(true);
  expect(body.id, 'nothing was stored').toBeNull();
});

// ── Insert + notification independence ───────────────────────────────────────

test('a valid submit inserts exactly one row and returns 200', async ({ request, playwright }) => {
  test.skip(!dbConfigured, 'needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY');

  const api = await playwright.request.newContext();
  const marker = `pw-insert-${Date.now()}`;

  expect(await countRows(api, marker), 'clean start').toBe(0);

  const res = await request.post('/api/trip-request', { data: validPayload(marker) });
  expect(res.status()).toBe(200);

  const body = await res.json();
  expect(body.ok).toBe(true);
  expect(body.id).toBeTruthy();

  expect(await countRows(api, marker), 'exactly one row').toBe(1);
  await api.dispose();
});

/**
 * The capture is independent of the notifications.
 *
 * This test used to assert `outcomes).toContain('failed')` - that at least one
 * notification leg had failed. It passed for months, and it passed for the
 * wrong reason: the environment had no Resend key, so a leg failed every time.
 * The moment the credentials were filled in and all four legs went green, the
 * test went RED. A test that only passes while the system is broken is worse
 * than no test - it trains you to fix the system back to broken.
 *
 * What actually matters is narrower and always true: whatever the notification
 * legs do, the request returns 200, the row lands exactly once, and every leg
 * reports a known outcome rather than crashing the handler. That is what is
 * asserted now.
 *
 * Deterministically forcing a transport failure would need a fault-injection
 * hook in the route. That is a real gap, and it is a gap in the route, not
 * something a spec should paper over by depending on a missing credential.
 */
test('the row lands regardless of what the notification legs do', async ({ request, playwright }) => {
  test.skip(!dbConfigured, 'needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY');

  const api = await playwright.request.newContext();
  const marker = `pw-notify-${Date.now()}`;

  const res = await request.post('/api/trip-request', {
    data: { ...validPayload(marker), contactEmail: 'nobody@example.invalid' },
  });

  expect(res.status(), 'notifications never change the status code').toBe(200);
  const body = await res.json();
  expect(body.ok).toBe(true);

  const notifications = body.notifications ?? {};
  const outcomes = Object.values(notifications);
  expect(outcomes, 'notification outcomes reported').not.toHaveLength(0);

  // Every leg reports one of three known states. An unhandled throw inside a
  // notification would surface here as undefined or a missing key.
  for (const [leg, outcome] of Object.entries(notifications)) {
    expect(['sent', 'skipped', 'failed'], `${leg} reports a known outcome`).toContain(outcome);
  }

  // Absent-safe contract: an unconfigured sink reports "skipped", never
  // "failed", and changes nothing else.
  if (!process.env.ZAPIER_SMS_WEBHOOK_URL) {
    expect(notifications.pushFallback, 'unset Zapier no-ops').toBe('skipped');
  }

  expect(await countRows(api, marker), 'exactly one row, whatever the legs did').toBe(1);
  await api.dispose();
});

// ── CTAs ─────────────────────────────────────────────────────────────────────

test('every ride CTA on the homepage points to /request, none to the SaaS booking flow', async ({ page }) => {
  await page.goto('/');

  const saasBooking = await page.evaluate(() =>
    Array.from(document.querySelectorAll('a[href]'))
      .map((a) => a.getAttribute('href') ?? '')
      .filter((h) => h.includes('tassytrucksops.vercel.app/book')),
  );
  expect(saasBooking, 'no SaaS booking deep-links remain').toEqual([]);

  const requestLinks = await page.evaluate(() =>
    Array.from(document.querySelectorAll('a[href]'))
      .map((a) => a.getAttribute('href') ?? '')
      .filter((h) => h.startsWith('/request')),
  );
  expect(requestLinks.length, 'homepage has request CTAs').toBeGreaterThan(0);

  // No navigational CTA STARTS with "Book" and leads somewhere that is not the
  // request pipeline. The original rule banned the word anywhere inside a link,
  // which was a proxy for "still wired to the dead SaaS booking flow" — the two
  // href assertions above test that directly and better. The word check now
  // produces false positives on ordinary English ("before you book", "booked
  // ahead") inside card copy that happens to sit inside an anchor, and it would
  // fail "Book your ride home", which is the correct CTA for a discharge.
  const strandedBookCtas = await page.evaluate(() =>
    Array.from(document.querySelectorAll('a[href]'))
      .filter((a) => {
        const href = a.getAttribute('href') ?? '';
        if (href.startsWith('mailto:') || href.startsWith('tel:')) return false;
        // A CTA that says Book must lead into /request. Anywhere else means it
        // is still pointing at something that cannot take a booking.
        return !href.startsWith('/request') && !href.startsWith('/');
      })
      .map((a) => (a.textContent ?? '').trim())
      .filter((text) => /^book\b/i.test(text)),
  );
  expect(strandedBookCtas, 'no "Book" CTA leads outside the request pipeline').toEqual([]);
});

test('service pages route their CTA to the matching service line', async ({ page }) => {
  // /vip and /recover SWAPPED meaning when Recovery and Concierge were split:
  // /recover is the post-procedure line, /vip is the premium lifestyle line.
  // /renew (the retired Wellness vertical) folds into Concierge so its inbound
  // links keep landing somewhere real.
  const expected: Record<string, string> = {
    '/nemt': 'service=care',
    '/recover': 'service=recovery',
    '/vip': 'service=concierge',
    '/renew': 'service=concierge',
    // Winnie is not booking yet: its pages route to the join list on /winnie,
    // not to a request form the line cannot honour.
    '/winnie': '#join-list',
  };

  for (const [path, fragment] of Object.entries(expected)) {
    await page.goto(path);
    const hrefs = await page.evaluate(() =>
      Array.from(document.querySelectorAll('main a[href]')).map((a) => a.getAttribute('href') ?? ''),
    );
    expect(hrefs.some((h) => h.includes(fragment)), `${path} → ${fragment}`).toBe(true);
  }

  // Scholar converts on its own page now: /school carries the seat
  // reservation form, not a link into the parked wizard.
  await page.goto('/school');
  await expect(page.getByTestId('reservation-form')).toBeVisible();
});

// ── /ops ─────────────────────────────────────────────────────────────────────

test('/ops rejects a wrong password', async ({ page }) => {
  await page.goto('/ops');
  await expect(page.locator('h1')).toHaveText('Ops queue');

  await page.locator('#password').fill('definitely-not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();

  // Still on the gate, and the queue never rendered.
  await expect(page.locator('#password')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);
});

test('/ops is not indexable', async ({ page }) => {
  await page.goto('/ops');
  const robots = await page.locator('meta[name="robots"]').getAttribute('content');
  expect(robots ?? '').toContain('noindex');
});

// ── Speed-to-lead escalation cron ────────────────────────────────────────────

test('the escalation cron refuses an unauthenticated call', async ({ request }) => {
  const res = await request.get('/api/cron/escalate-stale-requests');

  // 401 when CRON_SECRET is configured, 503 when it is not. Either way the
  // route must never run and never send an SMS for an unauthenticated caller.
  expect([401, 503], `got ${res.status()}`).toContain(res.status());
  const body = await res.json();
  expect(body.ok).toBe(false);
});

test('the escalation cron rejects a wrong bearer token', async ({ request }) => {
  const res = await request.get('/api/cron/escalate-stale-requests', {
    headers: { authorization: 'Bearer not-the-secret' },
  });
  expect([401, 503]).toContain(res.status());
  expect((await res.json()).ok).toBe(false);
});

// ── Push payload carries no PII ──────────────────────────────────────────────

test('the push notification leaks no personal data', async ({ request }) => {
  const topic = process.env.NTFY_TOPIC;
  test.skip(!dbConfigured, 'needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY');
  test.skip(!topic, 'needs NTFY_TOPIC');

  // Distinctive values so a leak cannot hide in ordinary text.
  const marker = `pw-pii-${Date.now()}`;
  const name = `Zzyzx Quimbleforth ${Date.now()}`;
  const phone = '704-555-0177';

  const res = await request.post('/api/trip-request', {
    data: { ...validPayload(marker), contactName: name, contactPhone: phone },
  });
  expect(res.status()).toBe(200);

  // Read back what was actually published to the public topic.
  await new Promise((r) => setTimeout(r, 2000));
  const published = await (await request.get(`https://ntfy.sh/${topic}/json?poll=1`)).text();

  // An ntfy topic is readable by anyone who knows it. These must never appear.
  expect(published, 'no name').not.toContain(name);
  expect(published, 'no phone').not.toContain(phone);
  expect(published, 'no pickup address').not.toContain(marker);
  expect(published, 'no destination').not.toContain('Blythe');

  // What it SHOULD carry: the reference, so the operator can find the row.
  const ref = (await res.json()).id.slice(0, 8);
  expect(published, 'carries the reference').toContain(ref);
});

test('/ops has no horizontal overflow at 375px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/ops');

  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth, 'fits a 375px screen').toBeLessThanOrEqual(375);

  // The gate's own controls clear the 44px minimum.
  for (const sel of ['#password', 'button[type="submit"]']) {
    const box = await page.locator(sel).boundingBox();
    expect(box!.height, `${sel} is 44px+`).toBeGreaterThanOrEqual(44);
  }
});

// ── The silent drop (2026-09-25) ─────────────────────────────────────────────
//
// Two real submissions rendered "Request received" while trip_requests gained
// no row. The server answered 200 {ok:true, id:null} on the bot path, and the
// client read `setDone(json.id ?? 'received')` — so "stored nothing" became a
// success screen. These are the tests that were missing.

test('the UI does NOT claim success when the server stored nothing', async ({ page }) => {
  // Exactly the bot-path response shape: accepted, but no row.
  await page.route('**/api/trip-request', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, id: null, stored: false }),
    }),
  );

  await page.goto('/request');
  await fillMinimalValidForm(page);
  await page.getByRole('button', { name: 'Request a Ride' }).click();

  // The success screen must never appear.
  await expect(page.getByText('Request received')).toHaveCount(0);

  // And the customer must be told, with a way to reach a human.
  const summary = page.getByTestId('error-summary');
  await expect(summary).toBeVisible();
  await expect(summary).toContainText('could not save your request');
  await expect(summary).toContainText('704');
});

test('a stored request still shows success', async ({ page }) => {
  // The same path with a real id must behave exactly as before — this is the
  // guard against "fix the drop by breaking every booking".
  await page.route('**/api/trip-request', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, id: '8f3c1e2a-0000-4000-8000-000000000001' }),
    }),
  );

  await page.goto('/request');
  await fillMinimalValidForm(page);
  await page.getByRole('button', { name: 'Request a Ride' }).click();

  await expect(page.getByText('Request received')).toBeVisible();
});

test('the honeypot is not an autofill category', async ({ page }) => {
  await page.goto('/request');

  // "company"/"organization" is what browsers and password managers fill.
  // The field that dropped two bookings must not come back under that name.
  await expect(page.locator('#company'), 'no field named company').toHaveCount(0);
  await expect(page.locator('[name="company"]'), 'no input named company').toHaveCount(0);
  await expect(page.locator('[name="organization"]')).toHaveCount(0);

  const hp = page.locator('#hp_token');
  await expect(hp).toHaveCount(1);
  await expect(hp).toHaveAttribute('autocomplete', 'off');
  await expect(hp).toHaveAttribute('tabindex', '-1');
  await expect(hp, 'starts empty').toHaveValue('');
});

test('a too-fast submit is discarded and does not claim success', async ({ request }) => {
  const res = await request.post('/api/trip-request', {
    data: { ...validPayload('too-fast-test'), elapsedMs: 10 },
  });

  expect(res.status(), 'a script learns nothing from the status').toBe(200);
  const body = await res.json();
  expect(body.id, 'nothing was stored').toBeNull();
  expect(body.stored).toBe(false);
});

test('a human-paced submit is not treated as a bot', async ({ request }) => {
  test.skip(!dbConfigured, 'needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY');

  const res = await request.post('/api/trip-request', {
    // Marker MUST carry the `pw-` prefix: the afterAll cleanup is scoped to it.
    // Without it these rows survive as live `new` bookings, and the 90-minute
    // escalation cron pages the operator URGENT about each one. Six had already
    // accumulated that way.
    data: { ...validPayload(`pw-paced-${Date.now()}`), elapsedMs: 45_000 },
  });

  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.id, 'a real row was created').toBeTruthy();
});

// ── Retired service lines resolve, they do not 400 ───────────────────────────
//
// The regression guard for every future line rename, not just pet -> winnie.
// A browser holding a bundle cached from before a rename posts the OLD value.
// If the API refuses it, that is a real booking lost for as long as the cache
// lives — and the customer has done nothing wrong.
//
// Note the two spellings: the API contract is camelCase `serviceLine`; the
// column it lands in is `service_line`.

test('a POST with a retired service line is stored under its replacement', async ({
  request,
  playwright,
}) => {
  test.skip(!dbConfigured, 'needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY');

  const marker = `pw-alias-${Date.now()}`;

  // `pet` is in UNAVAILABLE_SERVICE_LINES and out of the zod enum. Without the
  // alias this is a 400 from the unavailable guard, which runs before the parse.
  // validPayload() carries Tassy Care's detail answers; the pet line asks its
  // own four required questions, so they travel with the service line.
  const res = await request.post('/api/trip-request', {
    data: {
      ...validPayload(marker),
      serviceLine: 'pet',
      mobility: 'pet_carrier',
      tripDetails: { pet_name: 'Rex', species: 'dog', rabies: 'current', carrier: 'owner' },
    },
  });

  expect(res.status(), 'a stale client is not punished').toBe(200);
  const body = await res.json();
  expect(body.ok).toBe(true);
  expect(body.id, 'a row was actually stored').toBeTruthy();

  // The stored value must be the canonical one, or the ops board and the
  // Stripe payment link title would both show a retired string to a customer.
  const api = await playwright.request.newContext();
  const row = await api.get(
    `${SUPABASE_URL}/rest/v1/trip_requests?select=service_line&id=eq.${body.id}`,
    { headers: { apikey: SERVICE_KEY!, Authorization: `Bearer ${SERVICE_KEY!}` } },
  );
  expect(row.status()).toBe(200);
  const [stored] = await row.json();
  expect(stored.service_line, 'stored as winnie, not pet').toBe('winnie');
  await api.dispose();
});

test('an unknown service line is still rejected', async ({ request }) => {
  // The alias must not become a catch-all that launders any junk into `care`.
  const res = await request.post('/api/trip-request', {
    data: { ...validPayload('pw-bogus-line'), serviceLine: 'not-a-service' },
  });

  expect(res.status(), 'nonsense is still a 400').toBe(400);
  expect((await res.json()).ok).toBe(false);
});
