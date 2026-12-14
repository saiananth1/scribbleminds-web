import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
// Installed Playwright types lag the runtime option; timers must keep
// advancing or the workbench stage never opens.
async function installFrozenClock(page: Page, time: string) {
  await (page.clock.install as (options: { time: Date; shouldAdvanceTime: boolean }) => Promise<void>)({
    time: new Date(time),
    shouldAdvanceTime: true,
  });
}


// The base date field starts empty (no default-to-today), so every replay below
// sets both inputs explicitly and the asserted ISO dates do not depend on the
// clock. The page clock is still installed with shouldAdvanceTime so the
// workbench timers (debounced live runs, stage transitions) keep advancing.
// Expected outputs were verified by replicating the add-days branch of
// src/tools/suite/calc-suite.ts in .scratch/add-days-probe/probe.mjs.
const ROUTE = '/utilities-tools/add-days/';

async function calculateFromLanding(page: Page, baseDate: string, days: string) {
  await page.getByRole('textbox', { name: 'Base date', exact: true }).fill(baseDate);
  // First click opens the workspace (the days field is secondary on the
  // landing stage) and runs with the starting value of 30.
  await page.getByRole('button', { name: 'Calculate Date', exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Days to add (+/-)', exact: true }).fill(days);
  await page.getByRole('button', { name: 'Calculate Date', exact: true }).click();
}

async function expectResult(page: Page, iso: string, text: string) {
  await expect(page.locator('[data-wb-meta]')).toHaveText(iso);
  await expect(page.locator('[data-wb-output] pre')).toHaveText(text);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('add-days landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/add-days\/$/);
  await expect(page.getByRole('heading', { name: 'Add / Subtract Days from Date', level: 1 })).toBeVisible();

  for (const id of ['add-subtract-days', 'worked-examples', 'how-days-are-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.ad-steps');
  await expect(steps).toContainText('Base date');
  await expect(steps).toContainText('Days to add (+/-)');
  await expect(steps).toContainText('Calculate Date');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Worked examples carry the probe-verified outputs.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('15 January 2026');
  await expect(examples).toContainText('2026-02-14 (Sat, 14 Feb 2026)');
  await expect(examples).toContainText('2027-01-19 (Tue, 19 Jan 2027)');
  await expect(examples).toContainText('2024-03-06 (Wed, 06 Mar 2024)');
  await expect(examples).toContainText('2026-02-19 (Thu, 19 Feb 2026)');

  // Calendar-days-only boundary links to the sibling weekday counter.
  await expect(page.locator('section[aria-labelledby="limits-and-errors"] a[href="/utilities-tools/working-days/"]')).toBeVisible();

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.ad-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('Select a valid start date.');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Add / Subtract Days from Date', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('add-days replay: +30 days rolls 15 Jan 2026 into February', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await calculateFromLanding(page, '2026-01-15', '30');
  await expectResult(page, '2026-02-14', '2026-02-14 (Sat, 14 Feb 2026)');
});

test('add-days replay: +30 days rolls 20 Dec 2026 into the next year', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await calculateFromLanding(page, '2026-12-20', '30');
  await expectResult(page, '2027-01-19', '2027-01-19 (Tue, 19 Jan 2027)');
});

test('add-days replay: +15 days crosses 29 Feb in leap year 2024', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await calculateFromLanding(page, '2024-02-20', '15');
  await expectResult(page, '2024-03-06', '2024-03-06 (Wed, 06 Mar 2024)');

  // Landing exactly on the leap day, then stepping past it.
  await calculateFromLanding(page, '2024-02-28', '1');
  await expectResult(page, '2024-02-29', '2024-02-29 (Thu, 29 Feb 2024)');
});

test('add-days replay: negative days move back across a month boundary', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await calculateFromLanding(page, '2026-03-01', '-10');
  await expectResult(page, '2026-02-19', '2026-02-19 (Thu, 19 Feb 2026)');
});

test('add-days replay: weekends count as calendar days (Friday +1 lands on Saturday)', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await calculateFromLanding(page, '2026-05-15', '1');
  await expectResult(page, '2026-05-16', '2026-05-16 (Sat, 16 May 2026)');
});

test('add-days refuses an empty base date with the published message', async ({ page }) => {
  await page.goto(ROUTE);
  await page.getByRole('button', { name: 'Calculate Date', exact: true }).click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('Select a valid start date.');
});

test('add-days landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for add-days stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/add-days/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ad-section')).toHaveCount(0);
});
