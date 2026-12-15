import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/design-suite.ts, dpi-calculator branch)
// divides Width (px) and Height (px) separately by Print DPI to get inches,
// then multiplies the *unrounded* inches by 2.54 for cm and 25.4 for mm.
// Inches and cm display to two decimals, mm to one. There is no target-size
// field, no unit toggle, no required-pixel or effective-DPI row, and no
// refusal path: each field is floored at 1 (Math.max), and an empty field
// parses to 0 and is then floored. Fractional entries are used as entered.
// The registry defaults are 3000 / 2000 / 300 (src/tools/suite/registry.ts).
// Expected outputs below were verified by replicating that arithmetic
// exactly in .scratch/dpi-calculator-probe/probe.mjs.
const ROUTE = '/design-tools/dpi-calculator/';
const ACTION = 'Calculate Print Size';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculateFromLanding(
  page: Page,
  values: { width: string; height: string; dpi: string },
) {
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill(values.width);
  // On the landing stage only the primary Width (px) field shows; Height (px)
  // and Print DPI are secondary fields, so open the workspace first when
  // hidden. This is a live text tool: the landing-stage button already
  // carries the action label, so clicking it runs the calculation directly.
  if (!(await page.getByRole('spinbutton', { name: 'Height (px)', exact: true }).isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill(values.width);
  await page.getByRole('spinbutton', { name: 'Height (px)', exact: true }).fill(values.height);
  await page.getByRole('spinbutton', { name: 'Print DPI', exact: true }).fill(values.dpi);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('dpi-calculator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/design-tools\/dpi-calculator\/$/);
  await expect(page.getByRole('heading', { name: 'DPI & Print Size Calculator', level: 1 })).toBeVisible();

  for (const id of ['calculate-print-size', 'worked-examples', 'how-print-size-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.dpi-steps');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('Print DPI');
  await expect(steps).toContainText('Calculate Print Size');
  await expect(steps).toContainText('Print Size (Inches)');
  await expect(steps).toContainText('Print Size (cm)');
  await expect(steps).toContainText('Print Size (mm)');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs, including the
  // defaults, the 300 vs 150 DPI comparison and the rounding edge where
  // both sides display as 3.33 in but the cm/mm rows differ.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('10.00" × 6.67" @ 300 DPI');
  await expect(examples).toContainText('25.40 cm × 16.93 cm');
  await expect(examples).toContainText('254.0 mm × 169.3 mm');
  await expect(examples).toContainText('8.27" × 11.69" @ 300 DPI');
  await expect(examples).toContainText('21.00 cm × 29.70 cm');
  await expect(examples).toContainText('210.0 mm × 297.0 mm');
  await expect(examples).toContainText('16.53" × 23.39" @ 150 DPI');
  await expect(examples).toContainText('41.99 cm × 59.40 cm');
  await expect(examples).toContainText('419.9 mm × 594.0 mm');
  await expect(examples).toContainText('8.47 cm × 8.46 cm');
  await expect(examples).toContainText('84.7 mm × 84.6 mm');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.dpi-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('1.00" × 1.00" @ 1 DPI');
  await details.locator('summary').click();
  await expect(details).toContainText('0.01 cm and 0.1 mm');
  await expect(details).toContainText('299.5 DPI');
  await expect(details).toContainText('7620.00 cm × 5080.00 cm');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'DPI & Print Size Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('dpi-calculator replay with the defaults: 3000 × 2000 at 300 DPI is 10.00" × 6.67"', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool on the landing stage: one click on the action runs it.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('10.00" × 6.67" @ 300 DPI');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Print Size (Inches)', '10.00 in × 6.67 in'],
    ['Print Size (cm)', '25.40 cm × 16.93 cm'],
    ['Print Size (mm)', '254.0 mm × 169.3 mm'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('dpi-calculator replay: 2480 × 3508 at 300 DPI reads 21.00 × 29.70 cm', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { width: '2480', height: '3508', dpi: '300' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('8.27" × 11.69" @ 300 DPI');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Print Size (Inches)', '8.27 in × 11.69 in'],
    ['Print Size (cm)', '21.00 cm × 29.70 cm'],
    ['Print Size (mm)', '210.0 mm × 297.0 mm'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('dpi-calculator replay: the same pixels at 150 DPI double the inch size', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { width: '2480', height: '3508', dpi: '150' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('16.53" × 23.39" @ 150 DPI');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Print Size (Inches)', '16.53 in × 23.39 in'],
    ['Print Size (cm)', '41.99 cm × 59.40 cm'],
    ['Print Size (mm)', '419.9 mm × 594.0 mm'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('dpi-calculator replay: 1000 × 999 at 300 DPI displays 3.33 in twice but cm and mm differ', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { width: '1000', height: '999', dpi: '300' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('3.33" × 3.33" @ 300 DPI');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Print Size (Inches)', '3.33 in × 3.33 in'],
    ['Print Size (cm)', '8.47 cm × 8.46 cm'],
    ['Print Size (mm)', '84.7 mm × 84.6 mm'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('dpi-calculator replay: fractional entries are used as entered, including a fractional DPI', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { width: '1000.5', height: '999.4', dpi: '299.5' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('3.34" × 3.34" @ 299.5 DPI');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Print Size (Inches)', '3.34 in × 3.34 in'],
    ['Print Size (cm)', '8.49 cm × 8.48 cm'],
    ['Print Size (mm)', '84.9 mm × 84.8 mm'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('dpi-calculator replay: 1 × 1 at 300 DPI displays 0.00 in alongside 0.01 cm and 0.1 mm', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { width: '1', height: '1', dpi: '300' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('0.00" × 0.00" @ 300 DPI');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Print Size (Inches)', '0.00 in × 0.00 in'],
    ['Print Size (cm)', '0.01 cm × 0.01 cm'],
    ['Print Size (mm)', '0.1 mm × 0.1 mm'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('dpi-calculator defines no refusal: empty, zero and negative entries are floored at 1 per field', async ({ page }) => {
  await page.goto(ROUTE);
  // All empty: each field reads as 0, then floors to 1.
  await calculateFromLanding(page, { width: '', height: '', dpi: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('1.00" × 1.00" @ 1 DPI');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Print Size (Inches)', '1.00 in × 1.00 in'],
    ['Print Size (cm)', '2.54 cm × 2.54 cm'],
    ['Print Size (mm)', '25.4 mm × 25.4 mm'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Zero Print DPI floors to a divisor of 1, which inflates the size enormously.
  await calculateFromLanding(page, { width: '3000', height: '2000', dpi: '0' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('3000.00" × 2000.00" @ 1 DPI');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Print Size (Inches)', '3000.00 in × 2000.00 in'],
    ['Print Size (cm)', '7620.00 cm × 5080.00 cm'],
    ['Print Size (mm)', '76200.0 mm × 50800.0 mm'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative width floors to 1 pixel, the same as zero for that field.
  await calculateFromLanding(page, { width: '-500', height: '2000', dpi: '300' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('0.00" × 6.67" @ 300 DPI');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Print Size (Inches)', '0.00 in × 6.67 in'],
    ['Print Size (cm)', '0.01 cm × 16.93 cm'],
    ['Print Size (mm)', '0.1 mm × 169.3 mm'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('dpi-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for dpi-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/dpi-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dpi-section')).toHaveCount(0);
});
