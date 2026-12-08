import { test, expect } from '@playwright/test';

test('home renders 6 cards in the service grid', async ({ page }) => {
  await page.goto('/');
  const grid = page.locator('#services .grid.md\\:grid-cols-2');
  await expect(grid.locator('a.card-tile')).toHaveCount(6);
});

test('heading reads Six lines of care', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.locator('#services h2').first(),
  ).toContainText('Six lines of care');
});

test('6th card is Tassy Scholar, leads with the forming route offer and links to /school', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('#services a.card-tile').nth(5);
  await expect(card).toContainText('Tassy Scholar');
  // The card leads with the family route offer (Phil, 2026-12-01; copy updated 2026-12-03):
  // the Park Road corridor route starting with Charlotte Catholic, the interest list for the
  // other schools, and the founder's EverDriven affiliation in the settled past-school-years
  // wording. It no longer says coming soon. Price is not asserted here on purpose,
  // so a price change does not break a layout test.
  await expect(card).toContainText('Door-to-door school routes');
  await expect(card).toContainText('Charlotte Catholic');
  await expect(card).toContainText('Reserve a seat');
  await expect(card).not.toContainText(/coming soon/i);
  await expect(card).toHaveAttribute('href', '/school');
});

test('/school loads with the parent-direct hero', async ({ page }) => {
  const res = await page.goto('/school');
  expect(res?.status()).toBe(200);
  await expect(page.locator('h1')).toContainText('Daily school transport');
});

// Scholar family routes are FORMING (Phil, 2026-12-01). /school sells seats on fixed routes and
// takes a reservation on the page itself: it does not send a parent into the (parked) booking
// wizard or the SaaS booking surface. This test guards that contract.
test('/school opens the gate: route formation, a reservation form, and no dead booking links', async ({ page }) => {
  await page.goto('/school');
  const main = page.locator('main');

  await expect(main.getByTestId('reservation-form')).toBeVisible();
  expect(await main.locator('a[href="#reserve"]').count(), 'hero CTA jumps to the form').toBeGreaterThanOrEqual(1);
  await expect(main).not.toContainText(/coming soon/i);

  // And nothing on the page still points at the dead SaaS booking surface.
  const deadLinks = await page.evaluate(() =>
    Array.from(document.querySelectorAll('a[href]'))
      .map((a) => a.getAttribute('href') ?? '')
      .filter((h) => h.includes('/book/school')),
  );
  expect(deadLinks, 'no SaaS school booking links remain').toEqual([]);

  await expect(main).not.toContainText('do not currently take direct parent bookings');
});

test('/sitemap.xml includes /school', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  expect(xml).toContain('https://www.tassytrucks.com/school');
});

test('LocalBusiness JSON-LD on / keeps the closed school line out of the offer catalog', async ({ page }) => {
  await page.goto('/');
  const ld = await page
    .locator('script[type="application/ld+json"]')
    .allTextContents();
  const joined = ld.join(' ');
  // Phil, 2026-12-07: the offer catalog lists only lines taking requests.
  // Scholar is parked ahead of launch, so its Offer entry came out of
  // hasOfferCatalog (app/layout.tsx) — the homepage card above still presents
  // the line; it is the bookable OFFER that is gone. When Scholar opens, the
  // entry returns and this assertion flips with it.
  expect(joined).not.toContain('Tassy Scholar — Alternative student transportation');
});
