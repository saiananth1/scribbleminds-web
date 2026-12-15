import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/calc-suite.ts, break-even-calculator branch)
// computes contribution = price - variableCost, refuses with
// 'Unit selling price must exceed variable unit cost.' when that contribution
// is zero or negative, and otherwise rounds units up:
//   units = ceil(fixed / contribution); revenue = units * price.
// Fixed costs and variable cost are floored at 0; price is not floored, but a
// price at or below the (floored) variable cost hits the same refusal. Money
// values are formatted en-US to two decimals with no currency prefix, and the
// registry defaults are 10000 / 50 / 20 (src/tools/suite/registry.ts).
// Expected outputs below were verified by replicating that arithmetic exactly
// in .scratch/break-even-calculator-probe/probe.mjs.
const ROUTE = '/business-tools/break-even-calculator/';
const ACTION = 'Calculate Break-Even';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculateFromLanding(
  page: Page,
  values: { fixedCosts: string; price: string; variableCost: string },
) {
  await page.getByLabel('Total fixed costs').fill(values.fixedCosts);
  // On the landing stage only the primary fixed-costs field shows; Unit
  // selling price and Variable cost per unit are secondary fields, so open
  // the workspace first when hidden. This is a live text tool: the
  // landing-stage button already carries the action label (no separate
  // "Open tool" step), and selecting it runs the calculation directly.
  if (!(await page.getByLabel('Unit selling price').isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await page.getByLabel('Total fixed costs').fill(values.fixedCosts);
  await page.getByLabel('Unit selling price').fill(values.price);
  await page.getByLabel('Variable cost per unit').fill(values.variableCost);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('break-even-calculator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/business-tools\/break-even-calculator\/$/);
  await expect(page.getByRole('heading', { name: 'Break-Even Calculator', level: 1 })).toBeVisible();

  for (const id of ['calculate-break-even', 'worked-examples', 'how-break-even-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.be-steps');
  await expect(steps).toContainText('Total fixed costs');
  await expect(steps).toContainText('Unit selling price');
  await expect(steps).toContainText('Variable cost per unit');
  await expect(steps).toContainText('Calculate Break-Even');
  await expect(steps).toContainText('Contribution Margin / Unit');
  await expect(steps).toContainText('Break-even Units');
  await expect(steps).toContainText('Break-even Revenue');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs, including the ceil case
  // on the defaults and the fractional-price case.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('333.33');
  await expect(examples).toContainText('Break-even: 334 units');
  await expect(examples).toContainText('16,700.00');
  await expect(examples).toContainText('Break-even: 200 units');
  await expect(examples).toContainText('8,000.00');
  await expect(examples).toContainText('8,346.66');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.be-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('Unit selling price must exceed variable unit cost.');
  await details.locator('summary').click();
  await expect(details).toContainText('333.366');
  await expect(details).toContainText('0 units and 0.00 revenue');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Break-Even Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('break-even-calculator replay with the defaults: 10000 / 50 / 20 is 334 units and 16,700.00 revenue', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool on the landing stage: one click on the action runs it.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Break-even: 334 units');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Contribution Margin / Unit', '30.00'],
    ['Break-even Units', '334'],
    ['Break-even Revenue', '16,700.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('break-even-calculator replay: exact division 6000 / 40 / 10 stays at 200 units', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { fixedCosts: '6000', price: '40', variableCost: '10' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Break-even: 200 units');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Contribution Margin / Unit', '30.00'],
    ['Break-even Units', '200'],
    ['Break-even Revenue', '8,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('break-even-calculator replay: fractional price 5000 / 24.99 / 9.99 is 334 units and 8,346.66 revenue', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { fixedCosts: '5000', price: '24.99', variableCost: '9.99' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Break-even: 334 units');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Contribution Margin / Unit', '15.00'],
    ['Break-even Units', '334'],
    ['Break-even Revenue', '8,346.66'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('break-even-calculator replay: units are rounded up, so 10001 / 50 / 20 is still 334 units', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { fixedCosts: '10001', price: '50', variableCost: '20' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Break-even: 334 units');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Contribution Margin / Unit', '30.00'],
    ['Break-even Units', '334'],
    ['Break-even Revenue', '16,700.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('break-even-calculator refuses a zero or negative contribution margin with the published message', async ({ page }) => {
  await page.goto(ROUTE);
  // Zero margin: price equal to variable cost is not enough.
  await calculateFromLanding(page, { fixedCosts: '10000', price: '20', variableCost: '20' });
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('Unit selling price must exceed variable unit cost.');

  // Negative margin: price below variable cost stops the same way.
  await calculateFromLanding(page, { fixedCosts: '10000', price: '15', variableCost: '20' });
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('Unit selling price must exceed variable unit cost.');
});

test('break-even-calculator floors zero, empty and negative fixed costs to 0 units and a negative variable cost to 0', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { fixedCosts: '0', price: '50', variableCost: '20' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Break-even: 0 units');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Contribution Margin / Unit', '30.00'],
    ['Break-even Units', '0'],
    ['Break-even Revenue', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // An empty fixed-costs field reads as 0, not as the 10000 starting value.
  await calculateFromLanding(page, { fixedCosts: '', price: '50', variableCost: '20' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Break-even: 0 units');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Contribution Margin / Unit', '30.00'],
    ['Break-even Units', '0'],
    ['Break-even Revenue', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative fixed-costs entry is floored to 0 the same way.
  await calculateFromLanding(page, { fixedCosts: '-5000', price: '50', variableCost: '20' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Break-even: 0 units');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Contribution Margin / Unit', '30.00'],
    ['Break-even Units', '0'],
    ['Break-even Revenue', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative variable cost is floored to 0, so the whole price contributes.
  await calculateFromLanding(page, { fixedCosts: '10000', price: '50', variableCost: '-5' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Break-even: 200 units');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Contribution Margin / Unit', '50.00'],
    ['Break-even Units', '200'],
    ['Break-even Revenue', '10,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('break-even-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for break-even-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/break-even-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.be-section')).toHaveCount(0);
});
