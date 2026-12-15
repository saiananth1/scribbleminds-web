import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/calc-suite.ts, freelance-rate-calculator
// branch) adds the two money entries and divides by billable hours:
//   rate = (annual + expenses) / billableHours; day rate = rate * 8.
// Inputs are floored with Math.max before that arithmetic: annual and
// expenses at 0, billable hours at 1. It has no refusal path: an empty
// field parses to 0 and is then floored, and zero billable hours divide
// by 1 rather than erroring. All amounts display as bare two-decimal
// numbers with no currency prefix (money(n, '')), and the day rate is
// formed from the unrounded hourly rate. The registry defaults are
// 90000 annual / 6000 expenses / 1200 billable hours
// (src/tools/suite/registry.ts). Expected outputs below were verified by
// replicating that arithmetic exactly in
// .scratch/freelance-rate-calculator-probe/probe.mjs.
const ROUTE = '/business-tools/freelance-rate-calculator/';
const ACTION = 'Calculate Rate';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculateFromLanding(
  page: Page,
  values: { annual: string; expenses: string; billableHours: string },
) {
  await page.getByRole('spinbutton', { name: 'Target annual income', exact: true }).fill(values.annual);
  // On the landing stage only the primary Target annual income field
  // shows; Annual overhead / expenses and Billable hours per year are
  // secondary fields, so open the workspace first when hidden. This is a
  // live text tool: the landing-stage button already carries the action
  // label, so clicking it runs the calculation directly.
  if (!(await page.getByRole('spinbutton', { name: 'Annual overhead / expenses', exact: true }).isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await expect(page.getByRole('spinbutton', { name: 'Annual overhead / expenses', exact: true })).toBeVisible();
  await page.getByRole('spinbutton', { name: 'Target annual income', exact: true }).fill(values.annual);
  await page.getByRole('spinbutton', { name: 'Annual overhead / expenses', exact: true }).fill(values.expenses);
  await page.getByRole('spinbutton', { name: 'Billable hours per year', exact: true }).fill(values.billableHours);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('freelance-rate-calculator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/business-tools\/freelance-rate-calculator\/$/);
  await expect(page.getByRole('heading', { name: 'Freelance Hourly Rate Calculator', level: 1 })).toBeVisible();

  for (const id of ['calculate-freelance-rate', 'worked-examples', 'how-freelance-rate-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.fr-steps');
  await expect(steps).toContainText('Target annual income');
  await expect(steps).toContainText('Annual overhead / expenses');
  await expect(steps).toContainText('Billable hours per year');
  await expect(steps).toContainText('Calculate Rate');
  await expect(steps).toContainText('Suggested rate:');
  await expect(steps).toContainText('Target Income + Expenses');
  await expect(steps).toContainText('Minimum Hourly Rate');
  await expect(steps).toContainText('Day Rate (8h)');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs, including the
  // non-even division and the billable-hours rescaling note.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('Suggested rate: 80.00/hr');
  await expect(examples).toContainText('96,000.00');
  await expect(examples).toContainText('640.00');
  await expect(examples).toContainText('Suggested rate: 75.00/hr');
  await expect(examples).toContainText('84.09');
  await expect(examples).toContainText('672.73');
  await expect(examples).toContainText('160.00');
  await expect(examples).toContainText('1,280.00');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.fr-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('96,000.00');
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('768,000.00');
  await details.locator('summary').click();
  await expect(details).toContainText('672.72');
  await expect(details).toContainText('0.0033');
  await expect(details).toContainText('999.5');
  await expect(details).toContainText('66.03');
  await expect(details).toContainText('528.26');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Freelance Hourly Rate Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('freelance-rate-calculator replay with the defaults: 90000 / 6000 / 1200 is 80.00/hr and a 640.00 day rate', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool on the landing stage: one click on the action runs it.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Suggested rate: 80.00/hr');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Amount'],
    ['Target Income + Expenses', '96,000.00'],
    ['Minimum Hourly Rate', '80.00'],
    ['Day Rate (8h)', '640.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('freelance-rate-calculator replay: exact division 66000 / 9000 / 1000 is 75.00/hr', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { annual: '66000', expenses: '9000', billableHours: '1000' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Suggested rate: 75.00/hr');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Amount'],
    ['Target Income + Expenses', '75,000.00'],
    ['Minimum Hourly Rate', '75.00'],
    ['Day Rate (8h)', '600.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('freelance-rate-calculator replay: non-even division 85000 / 7500 / 1100 displays 84.09/hr with a 672.73 day rate from the unrounded rate', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { annual: '85000', expenses: '7500', billableHours: '1100' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Suggested rate: 84.09/hr');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Amount'],
    ['Target Income + Expenses', '92,500.00'],
    ['Minimum Hourly Rate', '84.09'],
    ['Day Rate (8h)', '672.73'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('freelance-rate-calculator replay: fractional billable hours 60000 / 6000 / 999.5 is 66.03/hr and 528.26 for the day row', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { annual: '60000', expenses: '6000', billableHours: '999.5' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Suggested rate: 66.03/hr');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Amount'],
    ['Target Income + Expenses', '66,000.00'],
    ['Minimum Hourly Rate', '66.03'],
    ['Day Rate (8h)', '528.26'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('freelance-rate-calculator defines no refusal: zero, empty or negative billable hours floor to 1, and zero money entries floor to 0', async ({ page }) => {
  await page.goto(ROUTE);
  // Zero billable hours: floored to 1, so the whole entered sum is the rate.
  await calculateFromLanding(page, { annual: '90000', expenses: '6000', billableHours: '0' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Suggested rate: 96,000.00/hr');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Amount'],
    ['Target Income + Expenses', '96,000.00'],
    ['Minimum Hourly Rate', '96,000.00'],
    ['Day Rate (8h)', '768,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // An empty billable-hours field reads as 0, then floors to 1 the same way.
  await calculateFromLanding(page, { annual: '90000', expenses: '6000', billableHours: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Suggested rate: 96,000.00/hr');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Amount'],
    ['Target Income + Expenses', '96,000.00'],
    ['Minimum Hourly Rate', '96,000.00'],
    ['Day Rate (8h)', '768,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative billable-hours entry is floored to 1 the same way.
  await calculateFromLanding(page, { annual: '90000', expenses: '6000', billableHours: '-5' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Suggested rate: 96,000.00/hr');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Amount'],
    ['Target Income + Expenses', '96,000.00'],
    ['Minimum Hourly Rate', '96,000.00'],
    ['Day Rate (8h)', '768,000.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // An empty target income reads as 0, not as the 90000 starting value.
  await calculateFromLanding(page, { annual: '', expenses: '6000', billableHours: '1200' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Suggested rate: 5.00/hr');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Amount'],
    ['Target Income + Expenses', '6,000.00'],
    ['Minimum Hourly Rate', '5.00'],
    ['Day Rate (8h)', '40.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Negative money entries are floored to 0 in the same way.
  await calculateFromLanding(page, { annual: '-5000', expenses: '6000', billableHours: '1200' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Suggested rate: 5.00/hr');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Amount'],
    ['Target Income + Expenses', '6,000.00'],
    ['Minimum Hourly Rate', '5.00'],
    ['Day Rate (8h)', '40.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  await calculateFromLanding(page, { annual: '90000', expenses: '-1000', billableHours: '1200' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Suggested rate: 75.00/hr');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Amount'],
    ['Target Income + Expenses', '90,000.00'],
    ['Minimum Hourly Rate', '75.00'],
    ['Day Rate (8h)', '600.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // All empty: money entries read as 0 and billable hours floor to 1.
  await calculateFromLanding(page, { annual: '', expenses: '', billableHours: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Suggested rate: 0.00/hr');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Amount'],
    ['Target Income + Expenses', '0.00'],
    ['Minimum Hourly Rate', '0.00'],
    ['Day Rate (8h)', '0.00'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('freelance-rate-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for freelance-rate-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/freelance-rate-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.fr-section')).toHaveCount(0);
});
