import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/calc-suite.ts, shared ctr/cpm/cpc branch)
// computes ctr = clicks / impressions * 100, cpm = spend / impressions * 1000
// and cpc = clicks > 0 ? spend / clicks : 0, from inputs floored with
// Math.max: impressions at 1, clicks and spend at 0. It has no refusal path:
// an empty field parses to 0 and is then floored, and zero clicks return a
// CPC of 0 rather than an error. CPM and CPC display as bare two-decimal
// numbers with no currency prefix (money(n, '')); the meta line shows CTR to
// two decimals and the CTR row to three. Impressions never enter the CPC
// quotient. The registry defaults are 500 spend / 250 clicks / 50000
// impressions (src/tools/suite/registry.ts). Expected outputs below were
// verified by replicating that arithmetic exactly in
// .scratch/cpc-calculator-probe/probe.mjs.
const ROUTE = '/business-tools/cpc-calculator/';
const ACTION = 'Calculate CPC';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculateFromLanding(
  page: Page,
  values: { spend: string; clicks: string; impressions: string },
) {
  await page.getByRole('spinbutton', { name: 'Total spend', exact: true }).fill(values.spend);
  // On the landing stage only the primary Total spend field shows; Total
  // clicks and Impressions are secondary fields, so open the workspace
  // first when hidden. This is a live text tool: the landing-stage button
  // already carries the action label, so clicking it runs the calculation
  // directly.
  if (!(await page.getByRole('spinbutton', { name: 'Total clicks', exact: true }).isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await expect(page.getByRole('spinbutton', { name: 'Total clicks', exact: true })).toBeVisible();
  await page.getByRole('spinbutton', { name: 'Total spend', exact: true }).fill(values.spend);
  await page.getByRole('spinbutton', { name: 'Total clicks', exact: true }).fill(values.clicks);
  await page.getByRole('spinbutton', { name: 'Impressions', exact: true }).fill(values.impressions);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('cpc-calculator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/business-tools\/cpc-calculator\/$/);
  await expect(page.getByRole('heading', { name: 'CPC Calculator', level: 1 })).toBeVisible();

  for (const id of ['calculate-cpc', 'worked-examples', 'how-cpc-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.cpc-steps');
  await expect(steps).toContainText('Total spend');
  await expect(steps).toContainText('Total clicks');
  await expect(steps).toContainText('Impressions');
  await expect(steps).toContainText('Calculate CPC');
  await expect(steps).toContainText('CTR (Click-Through Rate)');
  await expect(steps).toContainText('CPM (Cost per 1,000 Impr.)');
  await expect(steps).toContainText('CPC (Cost per Click)');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs, including the
  // non-even division and the impressions-only change.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('CPC: 2.00');
  await expect(examples).toContainText('0.500%');
  await expect(examples).toContainText('CPC: 2.50');
  await expect(examples).toContainText('1.400%');
  await expect(examples).toContainText('35.00');
  await expect(examples).toContainText('33.33');
  await expect(examples).toContainText('0.300%');
  await expect(examples).toContainText('2.500%');
  await expect(examples).toContainText('50.00');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.cpc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('CPC 0.00');
  await details.locator('summary').click();
  await expect(details).toContainText('25000.000%');
  await expect(details).toContainText('500,000.00');
  await expect(details).toContainText('14.29');
  await expect(details).toContainText('0.001');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'CPC Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('cpc-calculator replay with the defaults: 500 / 250 / 50000 is CPC 2.00', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool on the landing stage: one click on the action runs it.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 0.50% · CPM 10.00 · CPC 2.00');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '0.500%'],
    ['CPM (Cost per 1,000 Impr.)', '10.00'],
    ['CPC (Cost per Click)', '2.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cpc-calculator replay: 2450 / 980 / 70000 is CPC 2.50', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { spend: '2450', clicks: '980', impressions: '70000' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 1.40% · CPM 35.00 · CPC 2.50');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '1.400%'],
    ['CPM (Cost per 1,000 Impr.)', '35.00'],
    ['CPC (Cost per Click)', '2.50'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cpc-calculator replay: non-even division 100 / 3 / 1000 displays CPC 33.33', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { spend: '100', clicks: '3', impressions: '1000' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 0.30% · CPM 100.00 · CPC 33.33');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '0.300%'],
    ['CPM (Cost per 1,000 Impr.)', '100.00'],
    ['CPC (Cost per Click)', '33.33'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cpc-calculator replay: changing impressions alone moves CTR and CPM, not CPC', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { spend: '500', clicks: '250', impressions: '10000' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 2.50% · CPM 50.00 · CPC 2.00');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '2.500%'],
    ['CPM (Cost per 1,000 Impr.)', '50.00'],
    ['CPC (Cost per Click)', '2.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cpc-calculator defines no refusal: zero clicks shows CPC 0.00, zero spend divides to 0.00, and empty or zero impressions floor to 1', async ({ page }) => {
  await page.goto(ROUTE);
  // Zero clicks: the branch returns CPC 0 instead of dividing, so CPM still shows.
  await calculateFromLanding(page, { spend: '500', clicks: '0', impressions: '50000' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 0.00% · CPM 10.00 · CPC 0.00');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '0.000%'],
    ['CPM (Cost per 1,000 Impr.)', '10.00'],
    ['CPC (Cost per Click)', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Zero spend with clicks above zero divides to a genuine 0.00.
  await calculateFromLanding(page, { spend: '0', clicks: '250', impressions: '50000' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 0.50% · CPM 0.00 · CPC 0.00');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '0.500%'],
    ['CPM (Cost per 1,000 Impr.)', '0.00'],
    ['CPC (Cost per Click)', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // An empty impressions field reads as 0, then floors to 1, inflating CTR and CPM only.
  await calculateFromLanding(page, { spend: '500', clicks: '250', impressions: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 25000.00% · CPM 500,000.00 · CPC 2.00');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '25000.000%'],
    ['CPM (Cost per 1,000 Impr.)', '500,000.00'],
    ['CPC (Cost per Click)', '2.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // All empty: spend and clicks read as 0 (CPC branch returns 0), impressions floor to 1.
  await calculateFromLanding(page, { spend: '', clicks: '', impressions: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CTR 0.00% · CPM 0.00 · CPC 0.00');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['CTR (Click-Through Rate)', '0.000%'],
    ['CPM (Cost per 1,000 Impr.)', '0.00'],
    ['CPC (Cost per Click)', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cpc-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for cpc-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/cpc-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cpc-section')).toHaveCount(0);
});
