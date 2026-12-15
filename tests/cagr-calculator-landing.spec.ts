import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/calc-suite.ts, cagr-calculator branch)
// computes cagr = (pow(end / start, 1 / years) - 1) * 100 from the three
// floored inputs: start and end at 0.01, years at 0.1 (Math.max). It has
// no refusal path: an empty field parses to 0 and is then floored, so
// blank, zero and negative entries produce floored rows instead of an
// error. Start/end always display with a "USD " prefix and two decimals;
// the CAGR meta line allows at most two decimals and the CAGR row at most
// three (trailing zeros dropped), and Years allows at most two. The
// registry defaults are 10000 / 18500 / 5 (src/tools/suite/registry.ts).
// Expected outputs below were verified by replicating that arithmetic
// exactly in .scratch/cagr-calculator-probe/probe.mjs.
const ROUTE = '/utilities-tools/cagr-calculator/';
const ACTION = 'Calculate CAGR';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculateFromLanding(
  page: Page,
  values: { start: string; end: string; years: string },
) {
  await page.getByRole('spinbutton', { name: 'Initial value', exact: true }).fill(values.start);
  // On the landing stage only the primary Initial value field shows;
  // Ending value and Years are secondary fields, so open the workspace
  // first when hidden. This is a live text tool: the landing-stage button
  // already carries the action label, so clicking it runs the calculation
  // directly.
  if (!(await page.getByRole('spinbutton', { name: 'Ending value', exact: true }).isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await page.getByRole('spinbutton', { name: 'Initial value', exact: true }).fill(values.start);
  await page.getByRole('spinbutton', { name: 'Ending value', exact: true }).fill(values.end);
  await page.getByRole('spinbutton', { name: 'Years', exact: true }).fill(values.years);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('cagr-calculator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/cagr-calculator\/$/);
  await expect(page.getByRole('heading', { name: 'CAGR Compound Annual Growth Calculator', level: 1 })).toBeVisible();

  for (const id of ['calculate-cagr', 'worked-examples', 'how-cagr-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.cg-steps');
  await expect(steps).toContainText('Initial value');
  await expect(steps).toContainText('Ending value');
  await expect(steps).toContainText('Years');
  await expect(steps).toContainText('Calculate CAGR');
  await expect(steps).toContainText('Start Value');
  await expect(steps).toContainText('End Value');
  await expect(steps).toContainText('CAGR');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs, including the
  // doubling, decline and fractional-span cases.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('CAGR: 13.09% per year');
  await expect(examples).toContainText('13.093%');
  await expect(examples).toContainText('10.409%');
  await expect(examples).toContainText('-12.945%');
  await expect(examples).toContainText('17.608%');
  await expect(examples).toContainText('23.856%');
  await expect(examples).toContainText('37.84%');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.cg-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('46,858.832%');
  await details.locator('summary').click();
  await expect(details).toContainText('1,692.398%');
  await expect(details).toContainText('159.374%');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'CAGR Compound Annual Growth Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('cagr-calculator replay with the defaults: 10000 / 18500 / 5 is 13.09% per year', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool on the landing stage: one click on the action runs it.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('CAGR: 13.09% per year');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Start Value', 'USD 10,000.00'],
    ['End Value', 'USD 18,500.00'],
    ['Years', '5'],
    ['CAGR', '13.093%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cagr-calculator replay: doubling 10000 / 20000 / 7 is 10.41% per year, not a simple 100/7 split', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { start: '10000', end: '20000', years: '7' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CAGR: 10.41% per year');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Start Value', 'USD 10,000.00'],
    ['End Value', 'USD 20,000.00'],
    ['Years', '7'],
    ['CAGR', '10.409%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cagr-calculator replay: a decline 10000 / 5000 / 5 is a negative -12.94% per year', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { start: '10000', end: '5000', years: '5' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CAGR: -12.94% per year');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Start Value', 'USD 10,000.00'],
    ['End Value', 'USD 5,000.00'],
    ['Years', '5'],
    ['CAGR', '-12.945%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cagr-calculator replay: fractional years 10000 / 15000 / 2.5 is 17.61% per year', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { start: '10000', end: '15000', years: '2.5' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CAGR: 17.61% per year');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Start Value', 'USD 10,000.00'],
    ['End Value', 'USD 15,000.00'],
    ['Years', '2.5'],
    ['CAGR', '17.608%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cagr-calculator defines no refusal: empty, zero and negative entries are floored, not errors', async ({ page }) => {
  await page.goto(ROUTE);
  // All empty: each field reads as 0, then floors to 0.01 / 0.01 / 0.1.
  await calculateFromLanding(page, { start: '', end: '', years: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CAGR: 0% per year');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Start Value', 'USD 0.01'],
    ['End Value', 'USD 0.01'],
    ['Years', '0.1'],
    ['CAGR', '0%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Zero years floors to 0.1, which annualizes the defaults to an extreme figure.
  await calculateFromLanding(page, { start: '10000', end: '18500', years: '0' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CAGR: 46,858.83% per year');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Start Value', 'USD 10,000.00'],
    ['End Value', 'USD 18,500.00'],
    ['Years', '0.1'],
    ['CAGR', '46,858.832%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative initial value floors to 0.01, the same as zero.
  await calculateFromLanding(page, { start: '-500', end: '18500', years: '5' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('CAGR: 1,692.4% per year');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Start Value', 'USD 0.01'],
    ['End Value', 'USD 18,500.00'],
    ['Years', '5'],
    ['CAGR', '1,692.398%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cagr-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for cagr-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/cagr-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cg-section')).toHaveCount(0);
});
