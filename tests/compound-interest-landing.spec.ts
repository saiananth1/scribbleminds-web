import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/calc-suite.ts, compound-interest branch)
// steps month by month over Years * 12 months: each month it adds the
// monthly contribution first, then, in a compounding month, multiplies the
// balance by 1 + (rate / 100) / compounding (compounding capped at 12 per
// year: Monthly 12, Quarterly 4, Annually 1). Principal, rate and monthly
// contribution are floored at 0; Years is clamped to 1..100. It has no
// refusal path: an empty field parses to 0 and is then floored/clamped.
// Total Contributions is principal + monthly * (years * 12), and Total
// Interest Earned is the unrounded balance minus that figure. All amounts
// display en-US to two decimals with grouping and no currency prefix. The
// registry defaults are 10000 / 7 / 10 / 500 / '12'
// (src/tools/suite/registry.ts). Expected outputs below were verified by
// replicating that arithmetic exactly in
// .scratch/compound-interest-probe/probe.mjs (the defaults and the
// 5000 / 6 / 5 / 200 / 12 case also match .scratch/results/compound-interest.json).
const ROUTE = '/utilities-tools/compound-interest/';
const ACTION = 'Project Growth';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculateFromLanding(
  page: Page,
  values: { principal: string; rate: string; years: string; monthly: string; frequency: string },
) {
  // Spinbutton/combobox roles (not labels) are used so guide headings and
  // step text that reuse the field names cannot collide with the controls.
  await page.getByRole('spinbutton', { name: 'Initial principal', exact: true }).fill(values.principal);
  // On the landing stage only the primary Initial principal field shows;
  // the rate, years, monthly contribution and Compounding fields are
  // secondary, so open the workspace first when hidden. This is a live
  // workbench tool: the landing-stage button already carries the action
  // label, so clicking it once opens the workspace (and runs the defaults),
  // after which every field can be filled and the action run again.
  if (!(await page.getByRole('spinbutton', { name: 'Annual interest rate (%)', exact: true }).isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await page.getByRole('spinbutton', { name: 'Initial principal', exact: true }).fill(values.principal);
  await page.getByRole('spinbutton', { name: 'Annual interest rate (%)', exact: true }).fill(values.rate);
  await page.getByRole('spinbutton', { name: 'Years', exact: true }).fill(values.years);
  await page.getByRole('spinbutton', { name: 'Monthly contribution', exact: true }).fill(values.monthly);
  await page.getByRole('combobox', { name: 'Compounding', exact: true }).selectOption(values.frequency);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('compound-interest landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/compound-interest\/$/);
  await expect(page.getByRole('heading', { name: 'Compound Interest Calculator', level: 1 })).toBeVisible();

  for (const id of ['project-growth', 'worked-examples', 'how-compound-interest-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.ci-steps');
  await expect(steps).toContainText('Initial principal');
  await expect(steps).toContainText('Annual interest rate (%)');
  await expect(steps).toContainText('Years');
  await expect(steps).toContainText('Monthly contribution');
  await expect(steps).toContainText('Compounding');
  await expect(steps).toContainText('Project Growth');
  await expect(steps).toContainText('Future Balance');
  await expect(steps).toContainText('Total Contributions');
  await expect(steps).toContainText('Total Interest Earned');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs: the defaults, the
  // frequency comparison with a monthly contribution, the zero-rate case,
  // and the lump-sum ordering paragraph.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('Future value: 107,143.85');
  await expect(examples).toContainText('37,143.85');
  await expect(examples).toContainText('Future value (Annually): 108,373.11');
  await expect(examples).toContainText('107,369.57');
  await expect(examples).toContainText('70,000.00');
  await expect(examples).toContainText('16,470.09');
  await expect(examples).toContainText('16,436.19');
  await expect(examples).toContainText('16,288.95');
  await expect(examples).toContainText('28,342.36');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.ci-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('16,955.34');
  await details.locator('summary').click();
  await expect(details).toContainText('34.8');
  await expect(details).toContainText('cannot be used to model withdrawals');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Compound Interest Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('compound-interest replay with the defaults: 10000 / 7 / 10 / 500 / Monthly is 107,143.85', async ({ page }) => {
  await page.goto(ROUTE);
  // Live workbench tool on the landing stage: one click on the action runs it.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Future value: 107,143.85');
  expect(await outputRows(page)).toEqual([
    ['Summary', 'Amount'],
    ['Future Balance', '107,143.85'],
    ['Total Contributions', '70,000.00'],
    ['Total Interest Earned', '37,143.85'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('compound-interest replay: 5000 / 6 / 5 / 200 / Monthly is 20,768.03', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { principal: '5000', rate: '6', years: '5', monthly: '200', frequency: '12' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Future value: 20,768.03');
  expect(await outputRows(page)).toEqual([
    ['Summary', 'Amount'],
    ['Future Balance', '20,768.03'],
    ['Total Contributions', '17,000.00'],
    ['Total Interest Earned', '3,768.03'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('compound-interest replay: with the defaults’ monthly contribution, Annually (108,373.11) beats Quarterly (107,369.57) beats Monthly (107,143.85)', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { principal: '10000', rate: '7', years: '10', monthly: '500', frequency: '4' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Future value: 107,369.57');
  expect(await outputRows(page)).toEqual([
    ['Summary', 'Amount'],
    ['Future Balance', '107,369.57'],
    ['Total Contributions', '70,000.00'],
    ['Total Interest Earned', '37,369.57'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  await calculateFromLanding(page, { principal: '10000', rate: '7', years: '10', monthly: '500', frequency: '1' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Future value: 108,373.11');
  expect(await outputRows(page)).toEqual([
    ['Summary', 'Amount'],
    ['Future Balance', '108,373.11'],
    ['Total Contributions', '70,000.00'],
    ['Total Interest Earned', '38,373.11'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('compound-interest replay: with no monthly contribution the lump-sum ordering holds — Monthly 16,470.09 above Annually 16,288.95', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { principal: '10000', rate: '5', years: '10', monthly: '0', frequency: '12' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Future value: 16,470.09');
  expect(await outputRows(page)).toEqual([
    ['Summary', 'Amount'],
    ['Future Balance', '16,470.09'],
    ['Total Contributions', '10,000.00'],
    ['Total Interest Earned', '6,470.09'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  await calculateFromLanding(page, { principal: '10000', rate: '5', years: '10', monthly: '0', frequency: '1' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Future value: 16,288.95');
  expect(await outputRows(page)).toEqual([
    ['Summary', 'Amount'],
    ['Future Balance', '16,288.95'],
    ['Total Contributions', '10,000.00'],
    ['Total Interest Earned', '6,288.95'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('compound-interest replay: a zero rate leaves the balance at the contributions total, 70,000.00 with 0.00 interest', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { principal: '10000', rate: '0', years: '10', monthly: '500', frequency: '12' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Future value: 70,000.00');
  expect(await outputRows(page)).toEqual([
    ['Summary', 'Amount'],
    ['Future Balance', '70,000.00'],
    ['Total Contributions', '70,000.00'],
    ['Total Interest Earned', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('compound-interest replay: fractional years 2.5 with the other defaults is 28,342.36 over 30 months', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { principal: '10000', rate: '7', years: '2.5', monthly: '500', frequency: '12' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Future value: 28,342.36');
  expect(await outputRows(page)).toEqual([
    ['Summary', 'Amount'],
    ['Future Balance', '28,342.36'],
    ['Total Contributions', '25,000.00'],
    ['Total Interest Earned', '3,342.36'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('compound-interest defines no refusal: empty, zero and negative entries are floored or clamped, not errors', async ({ page }) => {
  await page.goto(ROUTE);
  // All empty: principal, rate and monthly read as 0; years reads as 0 and
  // clamps to 1, but with zero amounts every row is still 0.00.
  await calculateFromLanding(page, { principal: '', rate: '', years: '', monthly: '', frequency: '12' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Future value: 0.00');
  expect(await outputRows(page)).toEqual([
    ['Summary', 'Amount'],
    ['Future Balance', '0.00'],
    ['Total Contributions', '0.00'],
    ['Total Interest Earned', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Zero years clamps to 1: the same result as entering 1 year.
  await calculateFromLanding(page, { principal: '10000', rate: '7', years: '0', monthly: '500', frequency: '12' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Future value: 16,955.34');
  expect(await outputRows(page)).toEqual([
    ['Summary', 'Amount'],
    ['Future Balance', '16,955.34'],
    ['Total Contributions', '16,000.00'],
    ['Total Interest Earned', '955.34'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Negative principal, rate and monthly contribution all floor to 0.
  await calculateFromLanding(page, { principal: '-5000', rate: '-3', years: '5', monthly: '-100', frequency: '12' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Future value: 0.00');
  expect(await outputRows(page)).toEqual([
    ['Summary', 'Amount'],
    ['Future Balance', '0.00'],
    ['Total Contributions', '0.00'],
    ['Total Interest Earned', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('compound-interest landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for compound-interest stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/compound-interest/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ci-section')).toHaveCount(0);
});
