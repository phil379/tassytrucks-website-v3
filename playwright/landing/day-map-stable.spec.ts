import { expect, test } from '@playwright/test';

// The day map's clock text gets wider as its 30-second day runs ("10:00 AM the midday hours" is
// the widest). At 360px that used to wrap the card's top row and grow the page by a line about
// 11 seconds after load (CI run #641, 2026-12-09). The row's height must not depend on the clock.
test.use({ viewport: { width: 360, height: 640 } });

test('day map: the top row is the same height at the widest clock reading', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const head = page.locator('.cdm-head');
  const clock = page.locator('.cdm-clock');
  await expect(clock).toContainText('airport window', { timeout: 10_000 });
  const before = (await head.boundingBox())!.height;
  await expect(clock).toHaveText(/1[0-2]:\d\d\s+[AP]M\s+the midday hours/, { timeout: 30_000 });
  expect((await head.boundingBox())!.height).toBe(before);
});

test('day map: the card never changes height across a full 30-second day', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.locator('.cdm-head').waitFor();
  // Sample the card and its two animated rows twice a second for a full cycle.
  // Before the fix the strip's "N lines active" wrapped as services started and the
  // card grew 15px ~2s after load (and the head can wrap at the widest clock
  // reading on a narrower font); the page height moved with it, which is what
  // failed CI run #641. The card, both rows and the page must all sit still.
  const samples: { card: number; head: number; stripHead: number; doc: number }[] = [];
  for (let i = 0; i < 64; i++) {
    samples.push(
      await page.evaluate(() => {
        const h = (sel: string) => document.querySelector(sel)!.getBoundingClientRect().height;
        return {
          card: h('.cdm'),
          head: h('.cdm-head'),
          stripHead: h('.cdm-strip-head'),
          doc: document.documentElement.scrollHeight,
        };
      }),
    );
    await page.waitForTimeout(500);
  }
  for (const key of ['card', 'head', 'stripHead', 'doc'] as const) {
    const first = samples[0][key];
    expect(samples.every((s) => s[key] === first), `${key} changed across the cycle`).toBe(true);
  }
});
