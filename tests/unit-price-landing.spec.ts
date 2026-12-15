import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/calc-suite.ts, unit-price branch) computes
// perUnit = price / quantity from exactly two floored inputs: price at 0 and
// quantity at 0.0001 (Math.max). It handles ONE package at a time: there is
// no second package, no unit selector (so no g/kg, oz/lb or ml/L conversion)
// and no winner/verdict line. The meta line and the "Price per 1 unit" row
// show perUnit to at most five decimals with trailing zeros dropped
// (fmt's maximumFractionDigits); "Price per 100 units" is money(perUnit*100),
// always a "USD " prefix with two decimals. The branch has no refusal path:
// an empty field parses (Number("")) to 0 and is then floored, so blank,
// zero and negative entries produce floored rows instead of an error. The
// registry defaults are price 12.99 / quantity 500
// (src/tools/suite/registry.ts, labels "Total price ($)" and
// "Weight / count / volume"). Expected outputs below were verified by
// replicating that arithmetic exactly in
// .scratch/unit-price-probe/probe.mjs.
const ROUTE = '/utilities-tools/unit-price/';
const ACTION = 'Compute Unit Price';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculateFromLanding(
  page: Page,
  values: { price: string; quantity: string },
) {
  await page.getByRole('spinbutton', { name: 'Total price ($)', exact: true }).fill(values.price);
  // On the landing stage only the primary Total price ($) field shows;
  // Weight / count / volume is a secondary field, so open the workspace
  // first when hidden. This is a live text tool: the landing-stage button
  // already carries the action label, so clicking it runs the calculation
  // directly.
  if (!(await page.getByRole('spinbutton', { name: 'Weight / count / volume', exact: true }).isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await page.getByRole('spinbutton', { name: 'Total price ($)', exact: true }).fill(values.price);
  await page.getByRole('spinbutton', { name: 'Weight / count / volume', exact: true }).fill(values.quantity);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('unit-price landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/unit-price\/$/);
  await expect(page.getByRole('heading', { name: 'Grocery & Package Unit Price Calculator', level: 1 })).toBeVisible();

  for (const id of ['compute-unit-price', 'worked-examples', 'how-unit-price-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.up-steps');
  await expect(steps).toContainText('Total price ($)');
  await expect(steps).toContainText('Weight / count / volume');
  await expect(steps).toContainText('Compute Unit Price');
  await expect(steps).toContainText('Price per 1 unit');
  await expect(steps).toContainText('Price per 100 units');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs, including the
  // two-package comparison run separately and the grams-vs-kilograms
  // unit-choice cases (the tool converts nothing itself).
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('Unit Price: 0.02598 per unit');
  await expect(examples).toContainText('USD 2.60');
  await expect(examples).toContainText('0.01996');
  await expect(examples).toContainText('USD 2.00');
  await expect(examples).toContainText('0.3325');
  await expect(examples).toContainText('USD 33.25');
  await expect(examples).toContainText('0.01298');
  await expect(examples).toContainText('USD 1.30');
  await expect(examples).toContainText('0.0775');
  await expect(examples).toContainText('0.07107');
  await expect(examples).toContainText('USD 0.60');
  await expect(examples).toContainText('USD 600.00');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.up-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('129,900');
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('USD 12,990,000.00');
  await details.locator('summary').click();
  await expect(details).toContainText('0.013');
  await expect(details).toContainText('100,000');
  await expect(details).toContainText('USD 10,000,000.00');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Grocery & Package Unit Price Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('unit-price replay with the defaults: 12.99 / 500 is 0.02598 per unit', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool on the landing stage: one click on the action runs it.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Unit Price: 0.02598 per unit');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Price per 1 unit', '0.02598'],
    ['Price per 100 units', 'USD 2.60'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('unit-price replay: 4.99 / 250 is 0.01996 per unit, USD 2.00 per 100 units', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { price: '4.99', quantity: '250' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Unit Price: 0.01996 per unit');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Price per 1 unit', '0.01996'],
    ['Price per 100 units', 'USD 2.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('unit-price replay: counting items 3.99 / 12 is 0.3325 per unit, USD 33.25 per 100 units', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { price: '3.99', quantity: '12' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Unit Price: 0.3325 per unit');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Price per 1 unit', '0.3325'],
    ['Price per 100 units', 'USD 33.25'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('unit-price replay: no unit conversion — 9.00 entered as 1500 g vs 1.5 kg scales by 1000', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { price: '9.00', quantity: '1500' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Unit Price: 0.006 per unit');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Price per 1 unit', '0.006'],
    ['Price per 100 units', 'USD 0.60'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Same package, quantity entered in kilograms: the tool converts nothing,
  // so every figure simply scales with the unit the user typed.
  await calculateFromLanding(page, { price: '9.00', quantity: '1.5' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Unit Price: 6 per unit');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Price per 1 unit', '6'],
    ['Price per 100 units', 'USD 600.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('unit-price replay: comparing packages means two separate runs, 2.48 / 32 oz vs 1.99 / 28 oz', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { price: '2.48', quantity: '32' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Unit Price: 0.0775 per unit');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Price per 1 unit', '0.0775'],
    ['Price per 100 units', 'USD 7.75'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  await calculateFromLanding(page, { price: '1.99', quantity: '28' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Unit Price: 0.07107 per unit');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Price per 1 unit', '0.07107'],
    ['Price per 100 units', 'USD 7.11'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('unit-price defines no refusal: empty, zero and negative entries are floored, not errors', async ({ page }) => {
  await page.goto(ROUTE);
  // All empty: each field reads as 0, then floors to 0 / 0.0001, giving 0.
  await calculateFromLanding(page, { price: '', quantity: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Unit Price: 0 per unit');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Price per 1 unit', '0'],
    ['Price per 100 units', 'USD 0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Zero quantity floors to 0.0001, which blows the defaults up to an extreme figure.
  await calculateFromLanding(page, { price: '12.99', quantity: '0' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Unit Price: 129,900 per unit');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Price per 1 unit', '129,900'],
    ['Price per 100 units', 'USD 12,990,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative price floors to 0, the same as zero.
  await calculateFromLanding(page, { price: '-5', quantity: '500' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Unit Price: 0 per unit');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Price per 1 unit', '0'],
    ['Price per 100 units', 'USD 0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative quantity floors to 0.0001, the same as zero.
  await calculateFromLanding(page, { price: '12.99', quantity: '-10' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Unit Price: 129,900 per unit');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Price per 1 unit', '129,900'],
    ['Price per 100 units', 'USD 12,990,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('unit-price landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for unit-price stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/unit-price/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.up-section')).toHaveCount(0);
});
