import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const SCREENSHOT_DIR = path.join(__dirname, 'screenshots', 'seo-2026-06-11');

type PageSpec = {
  path: string;
  h1: string; // lowercase fragment that must appear in the h1
  cta: string[]; // substrings that must all appear in the primary CTA href
  winnie?: boolean; // paw icon + vaccine/liability checks
  table?: boolean; // comparison table + published date checks
};

const PAGES: PageSpec[] = [
  // MEGA_SEO_001
  { path: '/partners', h1: 'partner with tassy transportation', cta: ['partners/signup', 'source=partners-page'] },
  { path: '/charlotte/nemt-rides', h1: 'nemt in charlotte', cta: ['service=care', 'utm_source=seo-nemt'] },
  { path: '/charlotte/dialysis-transport', h1: 'dialysis transport in charlotte', cta: ['service=care', 'utm_source=seo-dialysis', 'recurring=1'] },
  { path: '/charlotte/post-surgery-transport', h1: 'post-surgery transport in charlotte', cta: ['service=recovery', 'utm_source=seo-postop'] },
  // Wheelchair rides are not open (Dec 9, 2026): like the Winnie pages, the
  // page's primary CTA is its join list, on the page itself.
  { path: '/charlotte/wheelchair-transport', h1: 'wheelchair transport in charlotte', cta: ['#join-list'] },
  { path: '/charlotte/veteran-transport', h1: 'veteran medical transport in charlotte', cta: ['service=care', 'utm_source=seo-veteran', 'payer=va'] },
  { path: '/charlotte/concierge-medical-transport', h1: 'concierge medical transport in charlotte', cta: ['service=concierge', 'utm_source=seo-concierge'] },
  { path: '/charlotte/best-nemt-providers', h1: 'best nemt providers in charlotte', cta: ['service=care', 'utm_source=seo-best'] },
  { path: '/charlotte/family-medical-rides', h1: 'request a medical ride for someone else', cta: ['service=care', 'utm_source=seo-family'] },
  { path: '/compare/tassy-vs-uber-health-vs-lyft-healthcare', h1: 'uber health', cta: ['service=care', 'utm_source=seo-compare'], table: true },
  // MEGA_SEO_002
  { path: '/partners/veterinary', h1: 'partner with winnie ride', cta: ['partners/signup', 'source=vet-partners', 'type=veterinary'], winnie: true },
  // The Winnie/pet pages no longer route to a booking form: since the Dec 3
  // sweep their primary CTA is the join list on /winnie.
  { path: '/charlotte/pet-transport', h1: 'pet transport in charlotte', cta: ['/winnie#join-list'], winnie: true },
  { path: '/charlotte/vet-appointment-rides', h1: 'rides to the vet in charlotte', cta: ['/winnie#join-list'], winnie: true },
  { path: '/charlotte/post-surgery-pet-transport', h1: 'post-surgery pet transport in charlotte', cta: ['/winnie#join-list'], winnie: true },
  { path: '/charlotte/pet-boarding-transport', h1: 'pet boarding', cta: ['/winnie#join-list'], winnie: true },
  { path: '/charlotte/calm-pet-transport', h1: 'calm pet transport in charlotte', cta: ['/winnie#join-list'], winnie: true },
  { path: '/charlotte/dog-grooming-pickup', h1: 'dog grooming pickup service in charlotte', cta: ['/winnie#join-list'], winnie: true },
  { path: '/compare/winnie-vs-uber-pet-vs-lyft-pet', h1: 'uber pet', cta: ['/winnie#join-list'], winnie: true, table: true },
];

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

for (const spec of PAGES) {
  const slug = spec.path.split('/').filter(Boolean).join('--');

  test.describe(spec.path, () => {
    test('desktop checks', async ({ page }) => {
      const res = await page.goto(spec.path);
      expect(res?.status(), 'status 200').toBe(200);

      // H1 contains primary keyword
      const h1 = await page.locator('h1').first().textContent();
      expect(h1?.toLowerCase().replace(/\s+/g, ' ')).toContain(spec.h1);

      // Meta description exists, <=160 chars
      const desc = await page
        .locator('meta[name="description"]')
        .getAttribute('content');
      expect(desc, 'meta description present').toBeTruthy();
      expect(desc!.length).toBeLessThanOrEqual(160);

      // Canonical
      const canonical = await page
        .locator('link[rel="canonical"]')
        .getAttribute('href');
      expect(canonical, 'canonical present').toBeTruthy();
      expect(canonical).toContain(spec.path);

      // JSON-LD: Service + FAQPage somewhere on the page
      const ld = await page
        .locator('script[type="application/ld+json"]')
        .allTextContents();
      const joined = ld.join(' ');
      expect(joined).toContain('"Service"');
      expect(joined).toContain('"FAQPage"');

      // Phone visible in DOM
      await expect(page.getByText('(704) 941-8508').first()).toBeVisible();

      // Primary CTA href
      const href = await page
        .locator('[data-testid="primary-cta"]')
        .getAttribute('href');
      // Ride CTAs point at the in-repo request pipeline. Partner (B2B) CTAs
      // point at the in-repo /partners/signup form, which replaced the deep
      // link into the SaaS signup. Join-list CTAs point at a #join-list
      // anchor — on /winnie for the pet pages, on the page itself for
      // wheelchair — because those lines are not booking yet, so the list
      // IS the conversion.
      const isRideCta = (href ?? '').startsWith('/request');
      const isFacilityCta = (href ?? '').startsWith('/partners/signup');
      const isJoinListCta = (href ?? '').endsWith('#join-list');
      expect(
        isRideCta || isFacilityCta || isJoinListCta,
        `CTA is a /request link, a partner signup link or a join-list link — got ${href}`,
      ).toBe(true);

      for (const fragment of spec.cta) {
        expect(href, `CTA contains ${fragment}`).toContain(fragment);
      }

      if (spec.winnie) {
        // Paw icon present
        expect(
          await page.locator('[data-testid="paw-icon"]').count(),
        ).toBeGreaterThan(0);
        // Differentiator language present
        const body = (await page.locator('body').textContent())?.toLowerCase() ?? '';
        expect(/vaccine|liability/.test(body), 'mentions vaccine or liability').toBe(true);
      }

      if (spec.table) {
        const table = page.locator('[data-testid="comparison-table"] tbody tr');
        expect(await table.count(), 'comparison table has 3+ rows').toBeGreaterThanOrEqual(3);
        await expect(page.getByText('Published December 3, 2026')).toBeVisible();
      }

      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `${slug}--desktop.png`),
        fullPage: false,
      });
    });

    test('mobile 375px: no overflow, CTA reachable', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto(spec.path);

      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(scrollWidth, 'no horizontal overflow').toBeLessThanOrEqual(375);

      await expect(
        page.locator('[data-testid="primary-cta"]'),
      ).toHaveCount(1);

      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `${slug}--mobile.png`),
        fullPage: false,
      });
    });
  });
}

test('sitemap.xml includes all 18 new routes', async ({ request }) => {
  const res = await request.get('/sitemap.xml');
  expect(res.status()).toBe(200);
  const xml = await res.text();
  for (const spec of PAGES) {
    expect(xml, `sitemap has ${spec.path}`).toContain(
      `https://www.tassytrucks.com${spec.path}`,
    );
  }
});

test('robots.txt allows all and points to sitemap', async ({ request }) => {
  const res = await request.get('/robots.txt');
  expect(res.status()).toBe(200);
  const txt = await res.text();
  expect(txt).toContain('Allow: /');
  expect(txt).toContain('sitemap.xml');
});

test('/winnie hub links to all 6 Charlotte Winnie pages', async ({ page }) => {
  await page.goto('/winnie');
  for (const target of [
    '/charlotte/pet-transport',
    '/charlotte/vet-appointment-rides',
    '/charlotte/post-surgery-pet-transport',
    '/charlotte/calm-pet-transport',
    '/charlotte/dog-grooming-pickup',
    '/charlotte/pet-boarding-transport',
  ]) {
    expect(
      await page.locator(`a[href="${target}"]`).count(),
      `/winnie links to ${target}`,
    ).toBeGreaterThan(0);
  }
});

test('OG image route renders', async ({ request }) => {
  const res = await request.get('/og-image/nemt-rides');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('image/png');
});

test('internal links between new pages resolve (no 404)', async ({ page, request }) => {
  const seen = new Set<string>();
  for (const spec of PAGES) {
    await page.goto(spec.path);
    const hrefs = await page
      .locator('main a[href^="/"]')
      .evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).getAttribute('href')!));
    for (const href of hrefs) {
      const clean = href.split('#')[0];
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      const res = await request.get(clean);
      expect(res.status(), `${clean} (linked from ${spec.path})`).toBe(200);
    }
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// FIX_PROD_143 — the 11 routes that had ZERO assertions.
// The 18 specs above cover the SEO clusters; these are the service hubs, the
// pricing page, /school and the three legal pages. Same file, same conventions
// as PageSpec above — these pages are built from ServicePage/bespoke layouts
// rather than LandingPageShell, so they carry no [data-testid="primary-cta"]
// and no Service+FAQPage JSON-LD, and are asserted on what they do guarantee.
// ─────────────────────────────────────────────────────────────────────────────

const BASE = 'https://www.tassytrucks.com';

type CorePageSpec = {
  path: string;
  /** false for the legal pages: they carry only the global header/footer CTAs. */
  bodyCta: boolean;
  /**
   * true when the page converts through its OWN form rather than a link into
   * /request: /winnie through its join-list form, /school through its seat
   * reservation form. The conversion check then counts the form.
   */
  formCta?: boolean;
};

const CORE_PAGES: CorePageSpec[] = [
  { path: '/', bodyCta: true },
  { path: '/nemt', bodyCta: true },
  { path: '/vip', bodyCta: true },
  { path: '/winnie', bodyCta: true, formCta: true },
  { path: '/renew', bodyCta: true },
  { path: '/recover', bodyCta: true },
  { path: '/pricing', bodyCta: true },
  { path: '/school', bodyCta: true, formCta: true },
  { path: '/privacy', bodyCta: false },
  { path: '/terms', bodyCta: false },
  { path: '/accessibility', bodyCta: false },
];

for (const spec of CORE_PAGES) {
  test.describe(spec.path, () => {
    test('core checks: status, single h1, canonical, description, CTA attribution', async ({ page }) => {
      const res = await page.goto(spec.path);
      expect(res?.status(), 'status 200').toBe(200);

      // Exactly one h1, and it is not empty.
      await expect(page.locator('h1'), 'exactly one h1').toHaveCount(1);
      const h1 = (await page.locator('h1').textContent())?.trim();
      expect(h1, 'h1 is not empty').toBeTruthy();

      // Canonical is present and points at this exact route.
      const canonical = await page
        .locator('link[rel="canonical"]')
        .getAttribute('href');
      expect(canonical, 'canonical present').toBeTruthy();
      expect(canonical, 'canonical matches route').toBe(
        spec.path === '/' ? BASE : `${BASE}${spec.path}`,
      );

      // Non-empty meta description.
      const desc = await page
        .locator('meta[name="description"]')
        .getAttribute('content');
      expect(desc, 'meta description present').toBeTruthy();
      expect(desc!.trim().length, 'meta description is not blank').toBeGreaterThan(0);

      // Every in-body SaaS deep-link must carry marketing attribution. Header and
      // footer are excluded: they are audited globally by scripts/audit-saas-links.ts.
      if (spec.bodyCta) {
        const unattributed = await page.evaluate(() => {
          const inChrome = (el: Element) =>
            !!el.closest('header') || !!el.closest('footer');
          return (
            Array.from(
              document.querySelectorAll('a[href*="tassytrucksops.vercel.app"]'),
            ) as HTMLAnchorElement[]
          )
            .filter((a) => !inChrome(a) && !a.href.includes('source='))
            .map((a) => a.getAttribute('href') ?? '');
        });
        expect(unattributed, 'every in-body SaaS CTA carries source=').toEqual([]);

        // A conversion CTA is now either a /request link (rides) or an
        // attributed SaaS link (facility signup, careers, subscriptions).
        // /school used to qualify only via the SaaS booking wizard; its plans
        // now route to /request, so counting SaaS links alone is wrong.
        // /winnie and /school convert through their own on-page forms now
        // (the join list, the seat reservation), so for them the form IS the
        // conversion and is what gets counted.
        const ctaCount = spec.formCta
          ? await page.locator('main form').count()
          : await page
              .locator('main a[href*="tassytrucksops.vercel.app"], main a[href^="/request"]')
              .count();
        expect(ctaCount, 'has at least one in-body conversion CTA').toBeGreaterThan(0);
      }
    });
  });
}

test('all 29 routes have a unique <title>', async ({ page }) => {
  const paths = [...PAGES.map((p) => p.path), ...CORE_PAGES.map((p) => p.path)];
  expect(paths.length, 'covers all 29 static routes').toBe(29);
  expect(new Set(paths).size, 'no duplicate paths in the suite').toBe(29);

  const seen = new Map<string, string>();
  for (const p of paths) {
    await page.goto(p);
    const title = (await page.title()).trim();
    expect(title, `${p} has a non-empty <title>`).toBeTruthy();
    expect(
      seen.has(title),
      `duplicate <title> "${title}" on ${p} and ${seen.get(title)}`,
    ).toBe(false);
    seen.set(title, p);
  }
});

// ── Machine-readable geography + AI-readability ──────────────────────────────

test('the root LocalBusiness names Charlotte AND Mecklenburg County', async ({ page }) => {
  await page.goto('/');
  const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).join(' ');

  expect(ld, 'LocalBusiness present').toContain('"LocalBusiness"');
  expect(ld, 'stable @id').toContain('https://www.tassytrucks.com/#business');
  expect(ld, 'areaServed present').toContain('"areaServed"');
  expect(ld, 'Charlotte').toContain('"Charlotte"');
  expect(ld, 'Mecklenburg County').toContain('"Mecklenburg County"');
  expect(ld, 'North Carolina').toContain('"North Carolina"');
});

test('every service hub declares its service area', async ({ page }) => {
  for (const path of ['/nemt', '/vip', '/winnie', '/renew', '/recover']) {
    await page.goto(path);
    const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).join(' ');
    expect(ld, `${path} has Service schema`).toContain('"Service"');
    expect(ld, `${path} names Charlotte`).toContain('"Charlotte"');
    expect(ld, `${path} names Mecklenburg County`).toContain('"Mecklenburg County"');
  }
});

test('llms.txt is published and states the service area and the request flow', async ({ request }) => {
  const res = await request.get('/llms.txt');
  expect(res.status(), 'llms.txt is served').toBe(200);

  const txt = await res.text();
  expect(txt).toContain('Tassy Transportation');
  expect(txt).toContain('Mecklenburg County');
  expect(txt).toContain('(704) 941-8508');
  expect(txt).toContain('https://www.tassytrucks.com/request');
  // Fact clarity: the not-yet-open line is stated as not open. (The sentence
  // wraps across lines in the file, so compare with whitespace normalised.)
  expect(txt.replace(/\s+/g, ' ')).toContain(
    'Winnie Ride is not open yet — it is join-list only, and joining the list is not a booking.',
  );
});

test('sitemap includes the conversion page and excludes the ops queue', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  expect(xml, '/request is discoverable').toContain('https://www.tassytrucks.com/request');
  expect(xml, '/ops is not in the sitemap').not.toContain('https://www.tassytrucks.com/ops');
});

test('the business record is service-area only — no address, no coordinates', async ({ page }) => {
  await page.goto('/');
  const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).join(' ');

  // Standing instruction: the only addresses available are residential, so the
  // business is described by where it OPERATES, never where it sits.
  expect(ld, 'no street address').not.toContain('streetAddress');
  expect(ld, 'no geo block').not.toContain('"geo"');
  expect(ld, 'no coordinates').not.toContain('GeoCoordinates');

  // Locality/region only is fine and is what identifies the market.
  expect(ld).toContain('"addressLocality":"Charlotte"');
});

test('root schema states a price range and does not assert 24/7 hours', async ({ page }) => {
  await page.goto('/');
  const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).join(' ');

  expect(ld, 'priceRange present').toContain('"priceRange":"$$"');
  // Real hours are unknown; asserting Mo-Su 00:00-23:59 was a 24/7 claim in
  // structured data. Omitted until the hours are known.
  expect(ld, 'no openingHours claim').not.toContain('openingHours');
});

test('the offer catalog does not advertise a line that is closed to requests', async ({ page }) => {
  await page.goto('/');
  const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
  const ld = scripts.join(' ');

  expect(ld, 'Guardian is not offered').not.toContain('Tassy Guardian');

  // Phil, 2026-12-07: the catalog lists only lines that are taking requests.
  // Winnie Ride (join-list only until its coverage is in force) and Tassy
  // Scholar (parked ahead of launch) came out of hasOfferCatalog in
  // app/layout.tsx, the same treatment the retired oncology line got. Their
  // names may still appear elsewhere in the business description — what this
  // test guards is the OFFER list, so it reads the catalog itself rather than
  // the joined text. (The concierge line's offer name is "Tassy Concierge",
  // not its old VIP name.)
  const catalogScript = scripts.find((t) => t.includes('hasOfferCatalog'));
  expect(catalogScript, 'an offer catalog is published').toBeTruthy();
  const catalog = JSON.parse(catalogScript!).hasOfferCatalog;
  const offered: string[] = catalog.itemListElement.map(
    (e: { itemOffered: { name: string } }) => e.itemOffered.name,
  );
  for (const name of ['Tassy Care', 'Tassy Concierge', 'Tassy Wellness']) {
    expect(offered.some((n) => n.includes(name)), `${name} still offered`).toBe(true);
  }
  for (const name of ['Winnie Ride', 'Tassy Scholar', 'Tassy Guardian']) {
    expect(offered.some((n) => n.includes(name)), `${name} not offered while closed`).toBe(false);
  }
});

test('/request publishes WebPage + ContactPoint schema', async ({ page }) => {
  await page.goto('/request');
  const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).join(' ');

  expect(ld).toContain('"WebPage"');
  expect(ld).toContain('"ContactPoint"');
  expect(ld).toContain('+1-704-941-8508');
  expect(ld).toContain('Mecklenburg County');
  expect(ld, 'linked to the one business record').toContain('https://www.tassytrucks.com/#business');
});

test('Guardian offers email as well as a phone call', async ({ page }) => {
  await page.goto('/recover');
  const hrefs = await page.evaluate(() =>
    Array.from(document.querySelectorAll('main a[href]')).map((a) => a.getAttribute('href') ?? ''),
  );
  expect(hrefs.some((h) => h.startsWith('tel:')), 'phone option').toBe(true);
  expect(hrefs.some((h) => h.startsWith('mailto:')), 'email option').toBe(true);
});
