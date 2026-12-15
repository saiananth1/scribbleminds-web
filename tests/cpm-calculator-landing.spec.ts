import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/calc-suite.ts, ctr/cpm/cpc shared branch)
// computes cpm = (spend / impressions) * 1000, ctr = clicks / impressions
// * 100 and cpc = clicks > 0 ? spend / clicks : 0 from floored inputs:
// impressions at 1, spend and clicks at 0 (Math.max). It has no refusal
// path: an empty field parses to 0 and is then floored, so blank, zero and
// negative entries produce floored rows instead of an error. The meta line
// shows CTR to two decimals and CPM/CPC as money with two decimals and no
// currency prefix; the CTR row shows three decimals. The registry defaults
// are 100000 impressions / 500 spend / 2000 clicks
// (src/tools/suite/registry.ts, cpm-calculator entry).
// Expected outputs below were verified by replicating that arithmetic
// exactly in .scratch/cpm-calculator-probe/probe.mjs.
const ROUTE = '/business-tools/cpm-calculator/';
const ACTION = 'Calculate CPM';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculateFromLanding(
  page: Page,
  values: { impressions: string; spend: string; clicks: string },
) {
  await page.getByRole('spinbutton', { name: 'Impressions', exact: true }).fill(values.impressions);
  // On the landing stage only the primary Impressions field shows;
  // Ad spend and Clicks are secondary fields, so open the workspace
  // first when hidden. This is a live text tool: the landing-stage button
  // already carries the action label, so clicking it runs the calculation
  // directly.
  if (!(await page.getByRole('spinbutton', { name: 'Ad spend', exact: true }).isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await page.getByRole('spinbutton', { name: 'Impressions', exact: true }).fill(values.impressions);
  await page.getByRole('spinbutton', { name: 'Ad spend', exact: true }).fill(values.spend);
  await page.getByRole('spinbutton', { name: 'Clicks', exact: true }).fill(values.clicks);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('cpm-calculator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/business-tools\/cpm-calculator\/$/);
  await expect(page.getByRole('heading', { name: 'CPM Calculator', level: 1 })).toBeVisible();

  for (const id of ['calculate-cpm', 'worked-examples', 'how-cpm-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.cpm-steps');
  await expect(steps).toContainText('Impressions');
  await expect(steps).toContainText('Ad spend');
  await expect(steps).toContainText('Clicks');
  await expect(steps).toContainText('Calculate CPM');
  await expect(steps).toContainText('CTR (Click-Through Rate)');
  await expect(steps).toContainText('CPM (Cost per 1,000 Impr.)');
  await expect(steps).toContainText('CPC (Cost per Click)');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs, including the
  // defaults, smaller/larger buys and the rounding case.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('CPM: 5.00 per 1,000 impressions');
  await expect(examples).toContainText('CPM: 2.00 per 1,000 impressions');
  await expect(examples).toContainText('CPM: 4.00 per 1,000 impressions');
  await expect(examples).toContainText('1.234%');
  await expect(examples).toContainText('CPM 5.00');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.cpm-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('500,000.00');
  await details.locator('summary').click();
  await expect(details).toContainText('CTR 2.00% · CPM 5.00 · CPC 0.25');
  await expect(details).toContainText('100000.5');

  expect(uploads).toEqual([]);
});

test('cpm-calculator replay with the defaults: 500 / 100000 is CPM 5.00', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool on the landing stage: one click on the action runs it.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 2.00% · CPM 5.00 · CPC 0.25');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '2.000%'],
    ['CPM (Cost per 1,000 Impr.)', '5.00'],
    ['CPC (Cost per Click)', '0.25'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cpm-calculator replay: 100 / 50000 is CPM 2.00', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { impressions: '50000', spend: '100', clicks: '500' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 1.00% · CPM 2.00 · CPC 0.20');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '1.000%'],
    ['CPM (Cost per 1,000 Impr.)', '2.00'],
    ['CPC (Cost per Click)', '0.20'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cpm-calculator replay: 600 / 150000 is CPM 4.00 with CPC rounded to 0.13', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { impressions: '150000', spend: '600', clicks: '4500' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 3.00% · CPM 4.00 · CPC 0.13');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '3.000%'],
    ['CPM (Cost per 1,000 Impr.)', '4.00'],
    ['CPC (Cost per Click)', '0.13'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cpm-calculator replay: rounding 333 / 100000 / 1234 is CPM 3.33, CTR row 1.234%', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { impressions: '100000', spend: '333', clicks: '1234' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 1.23% · CPM 3.33 · CPC 0.27');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '1.234%'],
    ['CPM (Cost per 1,000 Impr.)', '3.33'],
    ['CPC (Cost per Click)', '0.27'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cpm-calculator defines no refusal: zero impressions and zero clicks are floored/guarded, not errors', async ({ page }) => {
  await page.goto(ROUTE);
  // Zero impressions floors to 1: CPM becomes spend × 1000.
  await calculateFromLanding(page, { impressions: '0', spend: '500', clicks: '2000' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 200000.00% · CPM 500,000.00 · CPC 0.25');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '200000.000%'],
    ['CPM (Cost per 1,000 Impr.)', '500,000.00'],
    ['CPC (Cost per Click)', '0.25'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Zero clicks guards CPC to 0 while CPM is unaffected.
  await calculateFromLanding(page, { impressions: '100000', spend: '500', clicks: '0' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 0.00% · CPM 5.00 · CPC 0.00');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '0.000%'],
    ['CPM (Cost per 1,000 Impr.)', '5.00'],
    ['CPC (Cost per Click)', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative spend floors to 0.
  await calculateFromLanding(page, { impressions: '100000', spend: '-50', clicks: '2000' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 2.00% · CPM 0.00 · CPC 0.00');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '2.000%'],
    ['CPM (Cost per 1,000 Impr.)', '0.00'],
    ['CPC (Cost per Click)', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // All empty: each field reads as 0, then floors to 1 / 0 / 0.
  await calculateFromLanding(page, { impressions: '', spend: '', clicks: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 0.00% · CPM 0.00 · CPC 0.00');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '0.000%'],
    ['CPM (Cost per 1,000 Impr.)', '0.00'],
    ['CPC (Cost per Click)', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cpm-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for cpm-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/cpm-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cpm-section')).toHaveCount(0);
});
