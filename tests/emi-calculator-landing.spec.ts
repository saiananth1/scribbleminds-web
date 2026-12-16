import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/calc-extras.ts, emi-calculator branch)
// computes, from the three entered values only:
//   principal = max(0, principal); annualRate = max(0, annualRate) / 100;
//   years = max(0.01, years); months = round(years * 12); r = annualRate / 12
//   (i.e. the entered annual percentage divided by 1200).
//   emi = r > 0 ? principal * r * (1 + r)^months / ((1 + r)^months - 1)
//               : principal / months        (zero-rate branch)
//   total = emi * months (unrounded); interest = total - principal.
// There is no refusal path: an empty field parses to 0 and is then floored,
// so blank, zero and negative entries produce floored rows instead of an
// error — including 0 months for empty/zero/negative years, which displays
// $∞ / $NaN. Money values carry a hardcoded $ prefix and two decimals
// (en-US); the Annual rate row shows two decimals plus %, and Tenure shows
// the (floored) years value beside the rounded month count actually used.
// The registry defaults are 250000 / 7.5 / 20 (src/tools/suite/registry.ts).
// Expected outputs below were verified by replicating that arithmetic
// exactly in .scratch/emi-calculator-probe/probe.mjs.
const ROUTE = '/utilities-tools/emi-calculator/';
const ACTION = 'EMI Calculator';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculateFromLanding(
  page: Page,
  values: { principal: string; rate: string; years: string },
) {
  await page.getByRole('spinbutton', { name: 'Principal amount', exact: true }).fill(values.principal);
  // On the landing stage only the primary Principal amount field shows;
  // Annual rate (%) and Years are secondary fields, so open the workspace
  // first when hidden. This is a live text tool: the landing-stage button
  // already carries the action label, so clicking it runs the calculation
  // directly.
  if (!(await page.getByRole('spinbutton', { name: 'Annual rate (%)', exact: true }).isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await page.getByRole('spinbutton', { name: 'Principal amount', exact: true }).fill(values.principal);
  await page.getByRole('spinbutton', { name: 'Annual rate (%)', exact: true }).fill(values.rate);
  await page.getByRole('spinbutton', { name: 'Years', exact: true }).fill(values.years);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('emi-calculator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/emi-calculator/');
});

test('emi-calculator replay with the defaults: 250000 / 7.5 / 20 is $2,013.98 over 240 months', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool on the landing stage: one click on the action runs it.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Monthly EMI $2,013.98 over 240 months.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Principal', '$250,000.00'],
    ['Annual rate', '7.50%'],
    ['Tenure', '20 year(s) (240 months)'],
    ['Monthly EMI', '$2,013.98'],
    ['Total interest', '$233,355.92'],
    ['Total payable', '$483,355.92'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('emi-calculator replay: textbook 100000 / 10 / 1 is $8,791.59 over 12 months', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { principal: '100000', rate: '10', years: '1' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Monthly EMI $8,791.59 over 12 months.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Principal', '$100,000.00'],
    ['Annual rate', '10.00%'],
    ['Tenure', '1 year(s) (12 months)'],
    ['Monthly EMI', '$8,791.59'],
    ['Total interest', '$5,499.06'],
    ['Total payable', '$105,499.06'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('emi-calculator replay: zero rate 12000 / 0 / 1 takes the principal ÷ months branch', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { principal: '12000', rate: '0', years: '1' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Monthly EMI $1,000.00 over 12 months.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Principal', '$12,000.00'],
    ['Annual rate', '0.00%'],
    ['Tenure', '1 year(s) (12 months)'],
    ['Monthly EMI', '$1,000.00'],
    ['Total interest', '$0.00'],
    ['Total payable', '$12,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('emi-calculator replay: fractional years 50000 / 12 / 1.5 is $3,049.10 over 18 months', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { principal: '50000', rate: '12', years: '1.5' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Monthly EMI $3,049.10 over 18 months.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Principal', '$50,000.00'],
    ['Annual rate', '12.00%'],
    ['Tenure', '1.5 year(s) (18 months)'],
    ['Monthly EMI', '$3,049.10'],
    ['Total interest', '$4,883.84'],
    ['Total payable', '$54,883.84'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('emi-calculator defines no refusal: empty and negative principal and rate are floored, not errors', async ({ page }) => {
  await page.goto(ROUTE);
  // An empty principal reads as 0, not as the 250000 starting value.
  await calculateFromLanding(page, { principal: '', rate: '7.5', years: '20' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Monthly EMI $0.00 over 240 months.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Principal', '$0.00'],
    ['Annual rate', '7.50%'],
    ['Tenure', '20 year(s) (240 months)'],
    ['Monthly EMI', '$0.00'],
    ['Total interest', '$0.00'],
    ['Total payable', '$0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative principal is floored to 0 the same way.
  await calculateFromLanding(page, { principal: '-5000', rate: '7.5', years: '20' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Monthly EMI $0.00 over 240 months.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Principal', '$0.00'],
    ['Annual rate', '7.50%'],
    ['Tenure', '20 year(s) (240 months)'],
    ['Monthly EMI', '$0.00'],
    ['Total interest', '$0.00'],
    ['Total payable', '$0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // An empty rate reads as 0% and takes the zero-rate branch.
  await calculateFromLanding(page, { principal: '12000', rate: '', years: '1' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Monthly EMI $1,000.00 over 12 months.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Principal', '$12,000.00'],
    ['Annual rate', '0.00%'],
    ['Tenure', '1 year(s) (12 months)'],
    ['Monthly EMI', '$1,000.00'],
    ['Total interest', '$0.00'],
    ['Total payable', '$12,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative rate is floored to 0% the same way.
  await calculateFromLanding(page, { principal: '12000', rate: '-3', years: '1' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Monthly EMI $1,000.00 over 12 months.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Principal', '$12,000.00'],
    ['Annual rate', '0.00%'],
    ['Tenure', '1 year(s) (12 months)'],
    ['Monthly EMI', '$1,000.00'],
    ['Total interest', '$0.00'],
    ['Total payable', '$12,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('emi-calculator rounds empty, zero and negative years to 0 months with $∞ / $NaN rows, not an error', async ({ page }) => {
  await page.goto(ROUTE);
  // Empty years: read as 0, floored to 0.01, rounds to 0 months.
  await calculateFromLanding(page, { principal: '10000', rate: '5', years: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Monthly EMI $∞ over 0 months.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Principal', '$10,000.00'],
    ['Annual rate', '5.00%'],
    ['Tenure', '0.01 year(s) (0 months)'],
    ['Monthly EMI', '$∞'],
    ['Total interest', '$NaN'],
    ['Total payable', '$NaN'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Zero years floors to the same 0.01 / 0 months.
  await calculateFromLanding(page, { principal: '10000', rate: '5', years: '0' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Monthly EMI $∞ over 0 months.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Principal', '$10,000.00'],
    ['Annual rate', '5.00%'],
    ['Tenure', '0.01 year(s) (0 months)'],
    ['Monthly EMI', '$∞'],
    ['Total interest', '$NaN'],
    ['Total payable', '$NaN'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative years entry floors the same way.
  await calculateFromLanding(page, { principal: '10000', rate: '5', years: '-2' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Monthly EMI $∞ over 0 months.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Principal', '$10,000.00'],
    ['Annual rate', '5.00%'],
    ['Tenure', '0.01 year(s) (0 months)'],
    ['Monthly EMI', '$∞'],
    ['Total interest', '$NaN'],
    ['Total payable', '$NaN'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // 0.05 years still rounds to a usable 1 month.
  await calculateFromLanding(page, { principal: '1200', rate: '12', years: '0.05' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Monthly EMI $1,212.00 over 1 months.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Principal', '$1,200.00'],
    ['Annual rate', '12.00%'],
    ['Tenure', '0.05 year(s) (1 months)'],
    ['Monthly EMI', '$1,212.00'],
    ['Total interest', '$12.00'],
    ['Total payable', '$1,212.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('emi-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for emi-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/emi-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.emi-section')).toHaveCount(0);
});
