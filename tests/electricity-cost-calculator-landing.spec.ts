import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/calc-suite.ts, electricity-cost-calculator
// branch) has no refusal path: each of watts/hours/rate is floored at 0 with
// Math.max(0, num(...)), and an empty field parses to 0, so blank, zero and
// negative entries all produce a zeroed table instead of an error. Expected
// outputs below were verified by replicating that arithmetic exactly in
// .scratch/electricity-cost-calculator-probe/probe.mjs:
//   kwhDay = (watts / 1000) * hours; daily cost = kwhDay * rate;
//   monthly (30d) = kwhDay * 30, yearly = kwhDay * 365, costs from the
//   unrounded kwhDay; daily kWh fmt max 2dp, monthly/yearly kWh max 1dp,
//   money always 2dp with a "USD " prefix. The registry defaults are
//   1200 W / 5 h / $0.18 per kWh (src/tools/suite/registry.ts).
const ROUTE = '/utilities-tools/electricity-cost-calculator/';
const ACTION = 'Calculate Energy Cost';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculateFromLanding(
  page: Page,
  values: { watts: string; hours: string; rate: string },
) {
  await page.getByLabel('Power draw (Watts)').fill(values.watts);
  // On the landing stage only the primary watts field shows; Hours per day
  // and Rate are secondary fields, so open the workspace first when hidden.
  // This is a live text tool: the landing-stage button already carries the
  // action label, so clicking it runs the calculation directly.
  if (!(await page.getByLabel('Hours per day').isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await page.getByLabel('Power draw (Watts)').fill(values.watts);
  await page.getByLabel('Hours per day').fill(values.hours);
  await page.getByLabel('Rate ($ / kWh)').fill(values.rate);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('electricity-cost-calculator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/electricity-cost-calculator\/$/);
  await expect(page.getByRole('heading', { name: 'Appliance Electricity Cost Calculator', level: 1 })).toBeVisible();

  for (const id of ['calculate-cost', 'worked-examples', 'how-cost-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.ec-steps');
  await expect(steps).toContainText('Power draw (Watts)');
  await expect(steps).toContainText('Hours per day');
  await expect(steps).toContainText('Rate ($ / kWh)');
  await expect(steps).toContainText('Calculate Energy Cost');
  await expect(steps).toContainText('Monthly (30d)');
  await expect(steps).toContainText('Yearly');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs, including fractional watts.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('100 W for 5 hours a day at $0.30/kWh');
  await expect(examples).toContainText('0.5 kWh');
  await expect(examples).toContainText('USD 0.15');
  await expect(examples).toContainText('182.5 kWh');
  await expect(examples).toContainText('USD 54.75');
  await expect(examples).toContainText('1,500 W for 6 hours a day at $0.30/kWh');
  await expect(examples).toContainText('3,285 kWh');
  await expect(examples).toContainText('USD 985.50');
  await expect(examples).toContainText('7.5 W for 5 hours a day at $0.30/kWh');
  await expect(examples).toContainText('0.04 kWh');
  await expect(examples).toContainText('13.7 kWh');
  await expect(examples).toContainText('USD 4.11');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.ec-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('USD 0.00');
  await details.locator('summary').click();
  await expect(details).toContainText('0.4 kWh');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Appliance Electricity Cost Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('electricity-cost-calculator replay with the defaults: 1200 W / 5 h / $0.18 is 6 kWh and USD 1.08 a day', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool on the landing stage: one click on the action runs it.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Daily: 6 kWh (USD 1.08) · Monthly: USD 32.40');
  expect(await outputRows(page)).toEqual([
    ['Period', 'kWh', 'Cost'],
    ['Daily', '6', 'USD 1.08'],
    ['Monthly (30d)', '180', 'USD 32.40'],
    ['Yearly', '2,190', 'USD 394.20'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('electricity-cost-calculator replay: 100 W / 5 h / $0.30 is 0.5 kWh a day, USD 4.50 monthly (30d) and USD 54.75 yearly', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { watts: '100', hours: '5', rate: '0.30' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Daily: 0.5 kWh (USD 0.15) · Monthly: USD 4.50');
  expect(await outputRows(page)).toEqual([
    ['Period', 'kWh', 'Cost'],
    ['Daily', '0.5', 'USD 0.15'],
    ['Monthly (30d)', '15', 'USD 4.50'],
    ['Yearly', '182.5', 'USD 54.75'],
  ]);
});

test('electricity-cost-calculator replay: 1500 W / 6 h / $0.30 is 9 kWh a day and USD 985.50 a year', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { watts: '1500', hours: '6', rate: '0.30' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Daily: 9 kWh (USD 2.70) · Monthly: USD 81.00');
  expect(await outputRows(page)).toEqual([
    ['Period', 'kWh', 'Cost'],
    ['Daily', '9', 'USD 2.70'],
    ['Monthly (30d)', '270', 'USD 81.00'],
    ['Yearly', '3,285', 'USD 985.50'],
  ]);
});

test('electricity-cost-calculator replay: fractional watts 7.5 W / 5 h / $0.30 displays rounded daily kWh from the unrounded value', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { watts: '7.5', hours: '5', rate: '0.30' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Daily: 0.04 kWh (USD 0.01) · Monthly: USD 0.34');
  expect(await outputRows(page)).toEqual([
    ['Period', 'kWh', 'Cost'],
    ['Daily', '0.04', 'USD 0.01'],
    ['Monthly (30d)', '1.1', 'USD 0.34'],
    ['Yearly', '13.7', 'USD 4.11'],
  ]);
});

test('electricity-cost-calculator replay: 1 W / 1 h / $0.18 displays 0 kWh daily yet USD 0.01 monthly (30d)', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { watts: '1', hours: '1', rate: '0.18' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Daily: 0 kWh (USD 0.00) · Monthly: USD 0.01');
  expect(await outputRows(page)).toEqual([
    ['Period', 'kWh', 'Cost'],
    ['Daily', '0', 'USD 0.00'],
    ['Monthly (30d)', '0', 'USD 0.01'],
    ['Yearly', '0.4', 'USD 0.07'],
  ]);
});

test('electricity-cost-calculator defines no refusal: empty fields and negative entries floor to zero, not an error', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { watts: '', hours: '', rate: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Daily: 0 kWh (USD 0.00) · Monthly: USD 0.00');
  expect(await outputRows(page)).toEqual([
    ['Period', 'kWh', 'Cost'],
    ['Daily', '0', 'USD 0.00'],
    ['Monthly (30d)', '0', 'USD 0.00'],
    ['Yearly', '0', 'USD 0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative wattage is floored to 0 the same way.
  await calculateFromLanding(page, { watts: '-100', hours: '5', rate: '0.30' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Daily: 0 kWh (USD 0.00) · Monthly: USD 0.00');
  expect(await outputRows(page)).toEqual([
    ['Period', 'kWh', 'Cost'],
    ['Daily', '0', 'USD 0.00'],
    ['Monthly (30d)', '0', 'USD 0.00'],
    ['Yearly', '0', 'USD 0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Zero hours likewise zeroes every row, whatever the wattage and rate.
  await calculateFromLanding(page, { watts: '100', hours: '0', rate: '0.30' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Daily: 0 kWh (USD 0.00) · Monthly: USD 0.00');
  expect(await outputRows(page)).toEqual([
    ['Period', 'kWh', 'Cost'],
    ['Daily', '0', 'USD 0.00'],
    ['Monthly (30d)', '0', 'USD 0.00'],
    ['Yearly', '0', 'USD 0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative rate keeps the kWh figures but zeroes every cost.
  await calculateFromLanding(page, { watts: '100', hours: '5', rate: '-0.30' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Daily: 0.5 kWh (USD 0.00) · Monthly: USD 0.00');
  expect(await outputRows(page)).toEqual([
    ['Period', 'kWh', 'Cost'],
    ['Daily', '0.5', 'USD 0.00'],
    ['Monthly (30d)', '15', 'USD 0.00'],
    ['Yearly', '182.5', 'USD 0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('electricity-cost-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for electricity-cost-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/electricity-cost-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ec-section')).toHaveCount(0);
});
