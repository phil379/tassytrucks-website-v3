import { test, expect } from '@playwright/test';
import { PLACES, stubPlaces } from '../support/maps-stub';
import { staffWinnieUrl } from '../support/staff-marker';
import { SCHOLAR_CLOSED_REASON, SCHOLAR_ENROLLMENT_OPEN } from '../support/scholar';

/**
 * The booking-flow findings from Muse's v3 testing report (2026-11-13), pinned.
 *
 *   Date picker   typing a date corrupted the year ("111320") in three of five bookings.
 *   F17           a corrected phone number kept its red error until the next submit.
 *   F19           the price showed before a date was picked, with no word that weekends cost more.
 *   F20           only Care said how the ride is paid.
 *   F21           a fully typed address never priced the trip; only a tapped suggestion did.
 *   F22           the Scholar form showed no price, even for the published $850 plan.
 *   Cookie banner covered the hero buttons on first paint.
 *
 * Same 3947 rig as address-pricing.spec.ts: fake Google key, Places answered by the spec.
 */
test.use({ baseURL: 'http://localhost:3947' });

const far = () => {
  const d = new Date(Date.now() + 5 * 86_400_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return { iso: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, mdy: `${p(d.getMonth() + 1)}${p(d.getDate())}${d.getFullYear()}`, slash: `${p(d.getMonth() + 1)}/${p(d.getDate())}/${d.getFullYear()}` };
};

test.describe('date and time', () => {
  test('typing the date keeps a four-digit year, and extra digits cannot corrupt it', async ({ page }) => {
    await page.goto('/request?service=care');
    const date = page.locator('#requestedAt');
    const f = far();
    await date.click();
    // Month, day, year, then two stray digits: the old field turned these into a six-digit year.
    await date.pressSequentially(`${f.mdy}20`);
    await expect(date).toHaveValue(f.slash);
    await page.locator('#requestedAt-time').selectOption('10:00');
    await expect(page.getByTestId('requestedAt-value')).toHaveValue(`${f.iso}T10:00`);
  });

  // Muse item 22 (re-test): the native date field still took "11/14/0261". The box is now plain
  // text that stops at eight digits, so no browser's year segment is involved.
  test('the date box is plain text, takes the slashes a rider types, and says what is wrong', async ({ page }) => {
    await page.goto('/request?service=care');
    const date = page.locator('#requestedAt');
    await expect(date).toHaveAttribute('type', 'text');
    const f = far();
    await date.pressSequentially(f.slash);
    await expect(date).toHaveValue(f.slash);
    await date.fill('');
    await date.pressSequentially('11140261'); // eight digits, wrong year
    await page.locator('#contactFirstName').click();
    await expect(page.getByTestId('requestedAt-date-error')).toContainText('Enter a valid date, for example');
    await page.locator('#requestedAt-time').selectOption('10:00');
    await expect(page.getByTestId('requestedAt-value')).toHaveValue('');
    await date.fill('');
    await date.pressSequentially('01/02/2020');
    await page.locator('#contactFirstName').click();
    // The error names the earliest date: past 8pm the 4-hour lead pushes it to tomorrow,
    // and "that date has passed" read as a bug. The exact date is the test day + 4h in
    // Charlotte time, so the shape is asserted, not the day.
    await expect(page.getByTestId('requestedAt-date-error')).toHaveText(
      /Pick a date from \d{2}\/\d{2}\/\d{4} on\./,
    );
    await date.fill('');
    await date.pressSequentially(f.slash);
    await expect(page.getByTestId('requestedAt-date-error')).toHaveCount(0);
    await expect(page.getByTestId('requestedAt-value')).toHaveValue(`${f.iso}T10:00`);
  });

  // Muse, three re-tests: a mouse click on a day closed the browser's popup and left the date
  // blank. The calendar is now drawn by the page, so this test clicks it like a person would.
  test('a mouse user can pick a date: open the calendar, click a day, the box is filled', async ({ page }) => {
    await page.goto('/request?service=care');
    const f = far();
    await page.getByTestId('requestedAt-calendar').click();
    const grid = page.getByTestId('requestedAt-calendar-grid');
    await expect(grid).toBeVisible();
    // Walk forward to the month of the target day, then click it.
    for (let i = 0; i < 14 && (await grid.locator(`[data-date="${f.iso}"]`).count()) === 0; i++) {
      await grid.getByRole('button', { name: 'Next month' }).click();
    }
    await grid.locator(`[data-date="${f.iso}"]`).click();
    await expect(grid).toHaveCount(0);
    await expect(page.locator('#requestedAt')).toHaveValue(f.slash);
    await page.locator('#requestedAt-time').selectOption('10:00');
    await expect(page.getByTestId('requestedAt-value')).toHaveValue(`${f.iso}T10:00`);
    // A day that has passed cannot be clicked.
    await page.getByTestId('requestedAt-calendar').click();
    for (let i = 0; i < 14 && (await grid.getByRole('button', { name: 'Previous month' }).isEnabled()); i++) {
      await grid.getByRole('button', { name: 'Previous month' }).click();
    }
    await expect(grid.locator('button[data-date]').first()).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(grid).toHaveCount(0);
  });

  test('pasting a date works, in the shapes people paste', async ({ page }) => {
    await page.goto('/request?service=care');
    const f = far();
    for (const text of [f.slash, f.iso]) {
      await page.locator('#requestedAt').evaluate((el, t) => {
        const data = new DataTransfer();
        data.setData('text', t);
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      }, text);
      await expect(page.locator('#requestedAt')).toHaveValue(f.slash);
      await page.locator('#requestedAt').fill('');
    }
  });

  test('picking sets one posted value; nothing is posted until both halves are chosen', async ({ page }) => {
    await page.goto('/request?service=care');
    const f = far();
    await page.locator('#requestedAt').fill(f.slash);
    await expect(page.getByTestId('requestedAt-value')).toHaveValue('');
    await page.locator('#requestedAt-time').selectOption('14:30');
    await expect(page.getByTestId('requestedAt-value')).toHaveValue(`${f.iso}T14:30`);
  });
});

test('F17: a flagged phone number clears as soon as it is corrected', async ({ page }) => {
  await page.goto('/request?service=care');
  await page.locator('form button[type=submit]').click();
  await expect(page.locator('#contactPhone-error')).toBeVisible();
  await page.locator('#contactPhone').fill('704555');
  await expect(page.locator('#contactPhone-error')).toBeVisible(); // still not a number we can call
  await page.locator('#contactPhone').fill('7045550142');
  await expect(page.locator('#contactPhone-error')).toHaveCount(0);
});

test.describe('with address suggestions', () => {
  test.beforeEach(async ({ page }) => {
    await stubPlaces(page);
  });

  test('F21: a complete typed address prices the trip without tapping a suggestion', async ({ page }) => {
    await page.goto(staffWinnieUrl());
    await page.locator('#pickupAddress').fill(`${PLACES.tourmaline!.main}, Charlotte, NC 28213`);
    await page.locator('#dropoffAddress').fill(`${PLACES.aransas!.main}, Charlotte, NC`);
    await page.locator('#contactFirstName').click(); // leave the field, as a typist does
    await expect(page.locator('[data-testid=trip-estimate]')).toContainText('$');
    await expect(page.locator('input[name=pickupAddressPlaceId]')).toHaveValue(PLACES.tourmaline!.placeId);
  });

  test('F21: a partial typed address is not guessed at; the rider is told to tap it', async ({ page }) => {
    await page.goto(staffWinnieUrl());
    await page.locator('#pickupAddress').fill('1220 Tourmaline');
    await page.locator('#contactFirstName').click();
    await expect(page.getByTestId('pickupAddress-pick-hint')).toBeVisible();
    await expect(page.locator('input[name=pickupAddressPlaceId]')).toHaveValue('');
  });

  // Muse item 24 (re-test): "2513 Pruitt St" with no city never priced, on either address.
  test('item 24: a street address typed with no city prices the trip, on pickup and destination', async ({ page }) => {
    for (const service of ['care', 'recovery', 'winnie', 'concierge']) {
      await page.goto(service === 'winnie' ? staffWinnieUrl() : `/request?service=${service}`);
      await page.locator('#pickupAddress').pressSequentially(PLACES.tourmaline!.main, { delay: 5 });
      await page.keyboard.press('Tab');
      await page.locator('#dropoffAddress').pressSequentially(PLACES.aransas!.main, { delay: 5 });
      await page.keyboard.press('Tab');
      await expect(page.locator('input[name=pickupAddressPlaceId]'), service).toHaveValue(PLACES.tourmaline!.placeId);
      await expect(page.locator('input[name=dropoffAddressPlaceId]'), service).toHaveValue(PLACES.aransas!.placeId);
      await expect(page.locator('[data-testid=trip-estimate]'), service).toContainText('$');
    }
  });

  test('item 24: an apartment typed in the address box still prices, and moves to the Apt box', async ({ page }) => {
    await page.goto('/request?service=care');
    await page.locator('#pickupAddress').fill(`${PLACES.tourmaline!.main} Apt 200`);
    await page.locator('#contactFirstName').click();
    await expect(page.locator('input[name=pickupAddressPlaceId]')).toHaveValue(PLACES.tourmaline!.placeId);
    await expect(page.locator('#pickupUnit')).toHaveValue('Apt 200');
  });

  // Muse item 25: "Charlotte" alone showed five suggestions and no instruction.
  test('item 25: the tap line shows while typing, and nothing is picked for the rider', async ({ page }) => {
    await page.goto('/request?service=care');
    await page.locator('#pickupAddress').pressSequentially('1220', { delay: 20 });
    await expect(page.getByTestId('pickupAddress-pick-hint')).toContainText('Tap your address in the list so we can price your trip.');
    await page.locator('#contactFirstName').click();
    await expect(page.getByTestId('pickupAddress-pick-hint')).toHaveText(
      'Tap your address in the list so we can price your trip. Click back into the box to see the list.',
    );
    await expect(page.locator('input[name=pickupAddressPlaceId]')).toHaveValue('');
  });

  // Muse item 28: a Saturday with no time still showed the weekday price.
  test('item 28: a Saturday on its own adds the weekend charge before a time is chosen', async ({ page }) => {
    const sat = new Date(Date.now() + 5 * 86_400_000);
    while (sat.getDay() !== 6) sat.setDate(sat.getDate() + 1);
    const p = (n: number) => String(n).padStart(2, '0');
    const typed = `${p(sat.getMonth() + 1)}/${p(sat.getDate())}/${sat.getFullYear()}`;
    for (const service of ['care', 'concierge']) {
      await page.goto(`/request?service=${service}`);
      await page.locator('#pickupAddress').fill(`${PLACES.tourmaline!.main}, Charlotte, NC`);
      await page.locator('#dropoffAddress').fill(`${PLACES.aransas!.main}, Charlotte, NC`);
      await page.locator('#contactFirstName').click();
      const panel = page.locator('[data-testid=trip-estimate]');
      await expect(panel).toContainText('$');
      const dollars = async () => Number(/\$(\d+)/.exec((await panel.textContent()) ?? '')![1]);
      const weekday = await dollars();
      await page.locator('#requestedAt').pressSequentially(typed);
      await expect(page.getByTestId('untimed-note')).toContainText('Daytime price for that date.');
      await expect(page.getByTestId('undated-note')).toHaveCount(0);
      expect(await dollars(), service).toBe(weekday + 20);
      // Concierge has no early or late charge (Phil, Oct 14): its line must not mention one.
      if (service === 'concierge') await expect(page.getByTestId('untimed-note')).not.toContainText('Early morning');
      else await expect(page.getByTestId('untimed-note')).toContainText('Early morning and evening pickups add $25.');
    }
  });

  test('F19: with no date the estimate says it is the weekday price; with a date the line goes', async ({ page }) => {
    await page.goto('/request?service=care');
    await page.locator('#pickupAddress').fill(`${PLACES.tourmaline!.main}, Charlotte, NC`);
    await page.locator('#dropoffAddress').fill(`${PLACES.aransas!.main}, Charlotte, NC`);
    await page.locator('#contactFirstName').click();
    await expect(page.getByTestId('undated-note')).toContainText('Weekday daytime price');
    await expect(page.getByTestId('undated-note')).toContainText('Weekends add $20');
    await page.locator('#requestedAt').fill(far().slash);
    await page.locator('#requestedAt-time').selectOption('10:00');
    await expect(page.getByTestId('undated-note')).toHaveCount(0);
    await expect(page.getByTestId('untimed-note')).toHaveCount(0);
  });
});

test('Winnie: a second pet brings up its own structured questions, and one pet hides them again', async ({ page }) => {
  await page.goto(staffWinnieUrl());
  await expect(page.locator('#details-pet_2_name')).toHaveCount(0);
  await page.locator('#passengers').fill('2');
  await expect(page.locator('#details-pet_2_name')).toBeVisible();
  await expect(page.locator('label[for=details-pet_2_name]')).toContainText("Second pet's name");
  await expect(page.locator('#details-pet_2_species')).toBeVisible();
  await expect(page.locator('#details-pet_2_rabies')).toBeVisible();
  await expect(page.locator('#details-pet_2_carrier')).toBeVisible();
  await page.locator('#passengers').fill('1');
  await expect(page.locator('#details-pet_2_name')).toHaveCount(0);
  // Not a Winnie question: Care with two riders never shows it.
  await page.goto('/request?service=care');
  await page.locator('#passengers').fill('2');
  await expect(page.locator('#details-pet_2_name')).toHaveCount(0);
});

test('wheelchair: the chair questions appear only for a wheelchair ride', async ({ page }) => {
  await page.goto('/request?service=care');
  await expect(page.locator('#details-wheelchair_type')).toHaveCount(0);
  // Spec 2 (Phil, 2026-12-09): the transfer option asks the chair type and
  // notes — never the boarding question, because the rider moves to a seat.
  await page.locator('#mobility').selectOption('wheelchair_transfer');
  await expect(page.locator('#details-wheelchair_type')).toBeVisible();
  await expect(page.locator('#details-wheelchair_notes')).toBeVisible();
  await expect(page.locator('#details-wheelchair_boarding')).toHaveCount(0);
  // Stays-in-chair is closed: the closed panel replaces the chair questions.
  await page.locator('#mobility').selectOption('wheelchair');
  await expect(page.getByTestId('wheelchair-closed-panel')).toBeVisible();
  await expect(page.locator('#details-wheelchair_type')).toHaveCount(0);
  await page.locator('#mobility').selectOption('ambulatory');
  await expect(page.locator('#details-wheelchair_type')).toHaveCount(0);
});

test('F20: every booking form says how the ride is paid', async ({ page }) => {
  // Pay at booking (Phil, 2026-11-20): on the firm-price lines the form now
  // carries the pay-at-booking sentence (lib/trip-request.ts COPY.howYouPayAtBooking)
  // — the price is shown before you book and paid when you book, on Stripe's
  // page. The old "we confirm first, then send a link" wording survives only
  // on the review-first lines. Scholar left this loop with its enrollment
  // (its form is parked; see F22 below).
  for (const service of ['recovery', 'concierge']) {
    await page.goto(`/request?service=${service}`);
    await expect(page.getByTestId('how-you-pay'), service).toContainText(
      'you pay it when you book, on a secure payment page',
    );
    await expect(page.getByTestId('how-you-pay'), service).toContainText('No card is taken on this form.');
  }
  // Winnie is a pay-at-booking line too; its form is reached the staff way.
  await page.goto(staffWinnieUrl());
  await expect(page.getByTestId('how-you-pay'), 'winnie').toContainText(
    'you pay it when you book, on a secure payment page',
  );
  await expect(page.getByTestId('how-you-pay'), 'winnie').toContainText('No card is taken on this form.');
  await page.goto('/request?service=care');
  await expect(page.locator('form')).toContainText('you pay it when you book, on a secure payment page');
  await expect(page.locator('form')).toContainText('No card is taken on this form.');
});

test('F22: Scholar shows a price before the first question, on the plan page and on the form', async ({ page }) => {
  test.skip(!SCHOLAR_ENROLLMENT_OPEN, SCHOLAR_CLOSED_REASON);
  await page.goto('/school/book/full-year');
  await expect(page.getByTestId('scholar-plan-price')).toContainText('$850 / month');
  await page.goto('/school/book/weekly');
  await expect(page.getByTestId('scholar-plan-price')).toContainText('Priced per route');
  await page.goto('/request?service=scholar');
  await expect(page.getByTestId('scholar-plan-price')).toContainText('$850 / month');
});
