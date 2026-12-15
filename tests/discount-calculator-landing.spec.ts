import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/calc-suite.ts, discount-calculator branch)
// computes savings = price * (rate / 100) and final = price - savings from
// a price floored at 0 and a rate clamped to 0..100. It has no tax step and
// no refusal path: an empty field parses to 0, so blank, zero, negative and
// over-100% entries produce floored/clamped rows instead of an error. Rows
// are 'Original Price', 'Discount (<clamped rate>%)' with a minus prefix on
// the saving (so a zero saving reads '-0.00'), and 'Final Price'; amounts
// are formatted en-US to two decimals with no currency prefix. The registry
// defaults are 100 / 20 (src/tools/suite/registry.ts).
// Expected outputs below were verified by replicating that arithmetic exactly
// in .scratch/discount-calculator-probe/probe.mjs.
const ROUTE = '/business-tools/discount-calculator/';
const ACTION = 'Calculate Discount';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculateFromLanding(
  page: Page,
  values: { price: string; rate: string },
) {
  await page.getByRole('spinbutton', { name: 'Original price', exact: true }).fill(values.price);
  // On the landing stage only the primary Original price field shows;
  // Discount (%) is a secondary field, so open the workspace first when
  // hidden. This is a live text tool: the landing-stage button already
  // carries the action label, so clicking it runs the calculation directly.
  if (!(await page.getByRole('spinbutton', { name: 'Discount (%)', exact: true }).isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await page.getByRole('spinbutton', { name: 'Original price', exact: true }).fill(values.price);
  await page.getByRole('spinbutton', { name: 'Discount (%)', exact: true }).fill(values.rate);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('discount-calculator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/business-tools\/discount-calculator\/$/);
  await expect(page.getByRole('heading', { name: 'Discount Calculator', level: 1 })).toBeVisible();

  for (const id of ['calculate-discount', 'worked-examples', 'how-discount-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.dc-steps');
  await expect(steps).toContainText('Original price');
  await expect(steps).toContainText('Discount (%)');
  await expect(steps).toContainText('Calculate Discount');
  await expect(steps).toContainText('Original Price');
  await expect(steps).toContainText('Discount (20%)');
  await expect(steps).toContainText('Final Price');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs, including the
  // fractional-cents case and the separately-rounded half-cent note.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('Final price: 80.00');
  await expect(examples).toContainText('8.9985');
  await expect(examples).toContainText('Final price: 50.99');
  await expect(examples).toContainText('Final price: 150.00');
  await expect(examples).toContainText('10.06');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.dc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('treated as 100');
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('Discount (100%)');
  await details.locator('summary').click();
  await expect(details).toContainText('50.9915');
  await expect(details).toContainText('Discount (12.5%)');
  await expect(details).toContainText('gives 0.00, Discount (0%)');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Discount Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('discount-calculator replay with the defaults: 100 at 20% off is a final price of 80.00', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool on the landing stage: one click on the action runs it.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Final price: 80.00');
  expect(await outputRows(page)).toEqual([
    ['Field', 'Amount'],
    ['Original Price', '100.00'],
    ['Discount (20%)', '-20.00'],
    ['Final Price', '80.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('discount-calculator replay: 59.99 at 15% off rounds the saving to 9.00 and the final price to 50.99', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { price: '59.99', rate: '15' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Final price: 50.99');
  expect(await outputRows(page)).toEqual([
    ['Field', 'Amount'],
    ['Original Price', '59.99'],
    ['Discount (15%)', '-9.00'],
    ['Final Price', '50.99'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('discount-calculator replay: 250 at 40% off is 150.00', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { price: '250', rate: '40' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Final price: 150.00');
  expect(await outputRows(page)).toEqual([
    ['Field', 'Amount'],
    ['Original Price', '250.00'],
    ['Discount (40%)', '-100.00'],
    ['Final Price', '150.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('discount-calculator replay: a fractional rate 80 at 12.5% keeps 12.5 in the row label', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { price: '80', rate: '12.5' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Final price: 70.00');
  expect(await outputRows(page)).toEqual([
    ['Field', 'Amount'],
    ['Original Price', '80.00'],
    ['Discount (12.5%)', '-10.00'],
    ['Final Price', '70.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('discount-calculator defines no refusal: over-100%, zero, negative and empty entries are clamped or floored, not errors', async ({ page }) => {
  await page.goto(ROUTE);
  // Over 100%: the rate clamps to 100 and the label shows the clamped value.
  await calculateFromLanding(page, { price: '100', rate: '150' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Final price: 0.00');
  expect(await outputRows(page)).toEqual([
    ['Field', 'Amount'],
    ['Original Price', '100.00'],
    ['Discount (100%)', '-100.00'],
    ['Final Price', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Zero rate: no saving, and the minus-signed row reads -0.00.
  await calculateFromLanding(page, { price: '100', rate: '0' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Final price: 100.00');
  expect(await outputRows(page)).toEqual([
    ['Field', 'Amount'],
    ['Original Price', '100.00'],
    ['Discount (0%)', '-0.00'],
    ['Final Price', '100.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative rate clamps to 0 the same way.
  await calculateFromLanding(page, { price: '100', rate: '-10' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Final price: 100.00');
  expect(await outputRows(page)).toEqual([
    ['Field', 'Amount'],
    ['Original Price', '100.00'],
    ['Discount (0%)', '-0.00'],
    ['Final Price', '100.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative original price floors to 0.
  await calculateFromLanding(page, { price: '-50', rate: '20' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Final price: 0.00');
  expect(await outputRows(page)).toEqual([
    ['Field', 'Amount'],
    ['Original Price', '0.00'],
    ['Discount (20%)', '-0.00'],
    ['Final Price', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Both empty: each field reads as 0, not as its starting value.
  await calculateFromLanding(page, { price: '', rate: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Final price: 0.00');
  expect(await outputRows(page)).toEqual([
    ['Field', 'Amount'],
    ['Original Price', '0.00'],
    ['Discount (0%)', '-0.00'],
    ['Final Price', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Half-cent case: unrounded saving and final are both 5.025 and both
  // display as 5.03, a cent over the displayed original when added.
  await calculateFromLanding(page, { price: '10.05', rate: '50' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Final price: 5.03');
  expect(await outputRows(page)).toEqual([
    ['Field', 'Amount'],
    ['Original Price', '10.05'],
    ['Discount (50%)', '-5.03'],
    ['Final Price', '5.03'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('discount-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for discount-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/discount-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dc-section')).toHaveCount(0);
});
