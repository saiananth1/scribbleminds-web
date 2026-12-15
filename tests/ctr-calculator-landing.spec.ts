import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/calc-suite.ts, shared ctr/cpm/cpc branch)
// computes ctr = clicks / impressions * 100, cpm = spend / impressions * 1000
// and cpc = clicks > 0 ? spend / clicks : 0, from inputs floored with
// Math.max: impressions at 1, clicks and spend at 0. It has no refusal path:
// an empty field parses to 0 and is then floored, and zero clicks return a
// CPC of 0 rather than an error. The meta line shows CTR to two decimals and
// the CTR row to three; CPM and CPC display as bare two-decimal numbers with
// no currency prefix (money(n, '')). This slug's registry defaults differ
// from its siblings: 100000 impressions / 2400 clicks / 500 total ad spend,
// button 'Calculate Ad Metrics' (src/tools/suite/registry.ts,
// ctr-calculator entry). Expected outputs below were verified by replicating
// that arithmetic exactly in .scratch/ctr-calculator-probe/probe.mjs.
const ROUTE = '/business-tools/ctr-calculator/';
const ACTION = 'Calculate Ad Metrics';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculateFromLanding(
  page: Page,
  values: { impressions: string; clicks: string; spend: string },
) {
  await page.getByRole('spinbutton', { name: 'Impressions', exact: true }).fill(values.impressions);
  // On the landing stage only the primary Impressions field shows; Clicks
  // and Total ad spend are secondary fields, so open the workspace first
  // when hidden. This is a live text tool: the landing-stage button already
  // carries the action label, so clicking it runs the calculation directly.
  if (!(await page.getByRole('spinbutton', { name: 'Clicks', exact: true }).isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await expect(page.getByRole('spinbutton', { name: 'Clicks', exact: true })).toBeVisible();
  await page.getByRole('spinbutton', { name: 'Impressions', exact: true }).fill(values.impressions);
  await page.getByRole('spinbutton', { name: 'Clicks', exact: true }).fill(values.clicks);
  await page.getByRole('spinbutton', { name: 'Total ad spend', exact: true }).fill(values.spend);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('ctr-calculator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/business-tools\/ctr-calculator\/$/);
  await expect(page.getByRole('heading', { name: 'CTR, CPM & CPC Calculator', level: 1 })).toBeVisible();

  for (const id of ['calculate-ctr', 'worked-examples', 'how-ctr-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.ctr-steps');
  await expect(steps).toContainText('Impressions');
  await expect(steps).toContainText('Clicks');
  await expect(steps).toContainText('Total ad spend');
  await expect(steps).toContainText('Calculate Ad Metrics');
  await expect(steps).toContainText('CTR (Click-Through Rate)');
  await expect(steps).toContainText('CPM (Cost per 1,000 Impr.)');
  await expect(steps).toContainText('CPC (Cost per Click)');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs for this slug's
  // defaults (2.400%), a smaller run and the non-even division.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('CTR: 2.400%');
  await expect(examples).toContainText('CTR 2.40% · CPM 5.00 · CPC 0.21');
  await expect(examples).toContainText('CTR: 1.200%');
  await expect(examples).toContainText('6.00');
  await expect(examples).toContainText('CTR: 0.778%');
  await expect(examples).toContainText('77.78');
  await expect(examples).toContainText('down to 0.10');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.ctr-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('240000.000%');
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('500,000.00');
  await details.locator('summary').click();
  await expect(details).toContainText('250.000%');
  await expect(details).toContainText('0.001%');
  await expect(details).toContainText('2.401%');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'CTR, CPM & CPC Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('ctr-calculator replay with the defaults: 100000 / 2400 / 500 is CTR 2.400%', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool on the landing stage: one click on the action runs it.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 2.40% · CPM 5.00 · CPC 0.21');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '2.400%'],
    ['CPM (Cost per 1,000 Impr.)', '5.00'],
    ['CPC (Cost per Click)', '0.21'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('ctr-calculator replay: 50000 / 600 / 300 is CTR 1.200%', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { impressions: '50000', clicks: '600', spend: '300' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 1.20% · CPM 6.00 · CPC 0.50');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '1.200%'],
    ['CPM (Cost per 1,000 Impr.)', '6.00'],
    ['CPC (Cost per Click)', '0.50'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('ctr-calculator replay: non-even division 900 / 7 / 70 displays CTR row 0.778%', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { impressions: '900', clicks: '7', spend: '70' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 0.78% · CPM 77.78 · CPC 10.00');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '0.778%'],
    ['CPM (Cost per 1,000 Impr.)', '77.78'],
    ['CPC (Cost per Click)', '10.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('ctr-calculator replay: changing spend alone leaves CTR, changing impressions alone leaves CPC', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { impressions: '100000', clicks: '2400', spend: '1000' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 2.40% · CPM 10.00 · CPC 0.42');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '2.400%'],
    ['CPM (Cost per 1,000 Impr.)', '10.00'],
    ['CPC (Cost per Click)', '0.42'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  await calculateFromLanding(page, { impressions: '200000', clicks: '2400', spend: '500' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 1.20% · CPM 2.50 · CPC 0.21');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '1.200%'],
    ['CPM (Cost per 1,000 Impr.)', '2.50'],
    ['CPC (Cost per Click)', '0.21'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('ctr-calculator defines no refusal: zero clicks guards CPC, zero impressions and empty fields floor, zero spend leaves CTR', async ({ page }) => {
  await page.goto(ROUTE);
  // Zero clicks: CTR divides to 0% and the CPC branch returns 0 instead of dividing.
  await calculateFromLanding(page, { impressions: '100000', clicks: '0', spend: '500' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 0.00% · CPM 5.00 · CPC 0.00');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '0.000%'],
    ['CPM (Cost per 1,000 Impr.)', '5.00'],
    ['CPC (Cost per Click)', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Zero spend with clicks above zero: CTR is unaffected, CPM and CPC divide to a genuine 0.00.
  await calculateFromLanding(page, { impressions: '100000', clicks: '2400', spend: '0' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 2.40% · CPM 0.00 · CPC 0.00');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '2.400%'],
    ['CPM (Cost per 1,000 Impr.)', '0.00'],
    ['CPC (Cost per Click)', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Zero impressions floors to 1, inflating CTR and CPM only; CPC never uses impressions.
  await calculateFromLanding(page, { impressions: '0', clicks: '2400', spend: '500' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 240000.00% · CPM 500,000.00 · CPC 0.21');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '240000.000%'],
    ['CPM (Cost per 1,000 Impr.)', '500,000.00'],
    ['CPC (Cost per Click)', '0.21'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // All empty: impressions read as 0 then floor to 1, clicks and spend read as 0.
  await calculateFromLanding(page, { impressions: '', clicks: '', spend: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 0.00% · CPM 0.00 · CPC 0.00');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '0.000%'],
    ['CPM (Cost per 1,000 Impr.)', '0.00'],
    ['CPC (Cost per Click)', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('ctr-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for ctr-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/ctr-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ctr-section')).toHaveCount(0);
});
