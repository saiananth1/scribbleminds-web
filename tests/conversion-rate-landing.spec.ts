import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, conversion-rate branch)
// computes cvr = conversions / visitors * 100 from inputs floored with
// Math.max: visitors at 1, conversions at 0. It has no refusal path: an
// empty field parses to 0 and is then floored, so blank, zero and negative
// entries produce floored rows instead of an error. Despite the funnel
// title, the registry has exactly two fields (visitors 5000 labelled
// 'Total visitors / sessions', conversions 165 labelled 'Completed
// conversions', button 'Calculate CVR' in src/tools/suite/registry.ts):
// there are no stage fields, editable stage names, per-step rows or an
// overall row — one run is one division, and a funnel step or a
// top-to-bottom figure is entered as a pair in separate runs. The meta
// line and the Conversion Rate row both show the percentage to two
// decimals; the Visitors and Conversions rows show counts to zero decimals
// with thousands separators. Expected outputs below were verified by
// replicating that arithmetic exactly in
// .scratch/conversion-rate-probe/probe.mjs and are recorded in
// tests/fixtures/examples/conversion-rate/cases.json.
const ROUTE = '/business-tools/conversion-rate/';
const ACTION = 'Calculate CVR';
const casesFile = fileURLToPath(new URL('./fixtures/examples/conversion-rate/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface ConversionInput {
  visitors: string;
  conversions: string;
}

interface ConversionCase {
  name: string;
  input: ConversionInput;
  expected: { meta: string; rows: string[][] } | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<ConversionCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: ConversionCase[] };
  return book.cases;
}

async function calculateFromLanding(page: Page, values: ConversionInput) {
  await page.getByRole('spinbutton', { name: 'Total visitors / sessions', exact: true }).fill(values.visitors);
  // On the landing stage only the primary Total visitors / sessions field
  // shows; Completed conversions is a secondary field, so open the
  // workspace first when hidden. This is a live text tool: the
  // landing-stage button already carries the action label, so clicking
  // it runs the calculation directly.
  if (!(await page.getByRole('spinbutton', { name: 'Completed conversions', exact: true }).isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await expect(page.getByRole('spinbutton', { name: 'Completed conversions', exact: true })).toBeVisible();
  await page.getByRole('spinbutton', { name: 'Total visitors / sessions', exact: true }).fill(values.visitors);
  await page.getByRole('spinbutton', { name: 'Completed conversions', exact: true }).fill(values.conversions);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('conversion-rate landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const cases = await loadCases();
  const defaults = cases.find((entry) => entry.name === 'defaults unchanged 5000 visitors 165 conversions')!;
  expect(defaults.expected!.meta).toBe('Conversion Rate: 3.30%');
  expect(defaults.expected!.rows).toEqual([
    ['Visitors', '5,000'],
    ['Conversions', '165'],
    ['Conversion Rate', '3.30%'],
  ]);

  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/business-tools\/conversion-rate\/$/);
  await expect(page.getByRole('heading', { name: 'Funnel Conversion Rate Calculator', level: 1 })).toBeVisible();

  for (const id of ['calculate-cvr', 'worked-examples', 'how-cvr-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.cvr-steps');
  await expect(steps).toContainText('Total visitors / sessions');
  await expect(steps).toContainText('Completed conversions');
  await expect(steps).toContainText('Calculate CVR');
  await expect(steps).toContainText('Visitors');
  await expect(steps).toContainText('Conversions');
  await expect(steps).toContainText('Conversion Rate');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs for this slug's
  // defaults (3.30%), a clean larger run, the non-even division, and the
  // one-pair-at-a-time funnel runs (25.00%, then 20.00%, first-to-last 5.00%).
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('Conversion Rate: 3.30%');
  await expect(examples).toContainText('Conversion Rate: 5.50%');
  await expect(examples).toContainText('Conversion Rate: 5.49%');
  await expect(examples).toContainText('25.00%');
  await expect(examples).toContainText('20.00%');
  await expect(examples).toContainText('5.00%');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.cvr-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('16500.00%');
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('One pair per run');
  await details.locator('summary').click();
  await expect(details).toContainText('250.00%');
  await expect(details).toContainText('150.00%');
  await expect(details).toContainText('5,001');
  await expect(details).toContainText('166');
  await expect(details).toContainText('3.31%');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Funnel Conversion Rate Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('conversion-rate replay with the defaults: 5000 / 165 is 3.30%', async ({ page }) => {
  await page.goto(ROUTE);
  // Live text tool on the landing stage: one click on the action runs it.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Conversion Rate: 3.30%');
  await expect.poll(async () => outputRows(page)).toEqual([
    ['Visitors', '5,000'],
    ['Conversions', '165'],
    ['Conversion Rate', '3.30%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('conversion-rate replay: 12800 / 704 is 5.50% and non-even 12345 / 678 is 5.49%', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { visitors: '12800', conversions: '704' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Conversion Rate: 5.50%');
  await expect.poll(async () => outputRows(page)).toEqual([
    ['Visitors', '12,800'],
    ['Conversions', '704'],
    ['Conversion Rate', '5.50%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  await calculateFromLanding(page, { visitors: '12345', conversions: '678' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Conversion Rate: 5.49%');
  await expect.poll(async () => outputRows(page)).toEqual([
    ['Visitors', '12,345'],
    ['Conversions', '678'],
    ['Conversion Rate', '5.49%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('conversion-rate replay: funnel pairs are separate one-pair runs, not a stage table', async ({ page }) => {
  await page.goto(ROUTE);
  // First step as one pair: 10000 entering, 2500 reaching the next stage.
  await calculateFromLanding(page, { visitors: '10000', conversions: '2500' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Conversion Rate: 25.00%');
  await expect.poll(async () => outputRows(page)).toEqual([
    ['Visitors', '10,000'],
    ['Conversions', '2,500'],
    ['Conversion Rate', '25.00%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Next step as its own pair: 2500 entering, 500 reaching the final stage.
  await calculateFromLanding(page, { visitors: '2500', conversions: '500' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Conversion Rate: 20.00%');
  await expect.poll(async () => outputRows(page)).toEqual([
    ['Visitors', '2,500'],
    ['Conversions', '500'],
    ['Conversion Rate', '20.00%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // First-to-last as one pair: the overall figure, still a single division.
  await calculateFromLanding(page, { visitors: '10000', conversions: '500' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Conversion Rate: 5.00%');
  await expect.poll(async () => outputRows(page)).toEqual([
    ['Visitors', '10,000'],
    ['Conversions', '500'],
    ['Conversion Rate', '5.00%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('conversion-rate replay: equal counts are 100.00% and more conversions than visitors is not capped', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, { visitors: '1000', conversions: '1000' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Conversion Rate: 100.00%');
  await expect.poll(async () => outputRows(page)).toEqual([
    ['Visitors', '1,000'],
    ['Conversions', '1,000'],
    ['Conversion Rate', '100.00%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Counts increasing downstream: nothing caps the rate at 100%.
  await calculateFromLanding(page, { visitors: '100', conversions: '250' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Conversion Rate: 250.00%');
  await expect.poll(async () => outputRows(page)).toEqual([
    ['Visitors', '100'],
    ['Conversions', '250'],
    ['Conversion Rate', '250.00%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('conversion-rate defines no refusal: zero conversions is genuine, zero visitors and empty fields floor, negative conversions floor to 0', async ({ page }) => {
  await page.goto(ROUTE);
  // Zero conversions with visitors entered: a genuine 0.00%.
  await calculateFromLanding(page, { visitors: '5000', conversions: '0' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Conversion Rate: 0.00%');
  await expect.poll(async () => outputRows(page)).toEqual([
    ['Visitors', '5,000'],
    ['Conversions', '0'],
    ['Conversion Rate', '0.00%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Zero visitors floors to 1, inflating the rate only.
  await calculateFromLanding(page, { visitors: '0', conversions: '165' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Conversion Rate: 16500.00%');
  await expect.poll(async () => outputRows(page)).toEqual([
    ['Visitors', '1'],
    ['Conversions', '165'],
    ['Conversion Rate', '16500.00%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // All empty: each field reads as 0, then floors to 1 / 0.
  await calculateFromLanding(page, { visitors: '', conversions: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Conversion Rate: 0.00%');
  await expect.poll(async () => outputRows(page)).toEqual([
    ['Visitors', '1'],
    ['Conversions', '0'],
    ['Conversion Rate', '0.00%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // A negative conversions entry floors to 0, the same as zero.
  await calculateFromLanding(page, { visitors: '5000', conversions: '-10' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Conversion Rate: 0.00%');
  await expect.poll(async () => outputRows(page)).toEqual([
    ['Visitors', '5,000'],
    ['Conversions', '0'],
    ['Conversion Rate', '0.00%'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('conversion-rate processor-only fractional shapes are asserted from the fixture, not replayed live', async ({ page }) => {
  const cases = await loadCases();
  const byName = new Map(cases.map((entry) => [entry.name, entry]));

  // Fractional entries are divided as parsed while count rows display to
  // zero decimals: 165.5 conversions displays as 166 with a 3.31% rate,
  // and 5000.5 visitors displays as 5,001 with the rate unchanged at 3.30%.
  const fractionalConversions = byName.get('fractional conversions 5000 visitors 165.5 conversions')!;
  expect(fractionalConversions.live).toBe(false);
  expect(fractionalConversions.expected).toEqual({
    meta: 'Conversion Rate: 3.31%',
    rows: [
      ['Visitors', '5,000'],
      ['Conversions', '166'],
      ['Conversion Rate', '3.31%'],
    ],
  });
  const fractionalVisitors = byName.get('fractional visitors 5000.5 visitors 165 conversions')!;
  expect(fractionalVisitors.live).toBe(false);
  expect(fractionalVisitors.expected).toEqual({
    meta: 'Conversion Rate: 3.30%',
    rows: [
      ['Visitors', '5,001'],
      ['Conversions', '165'],
      ['Conversion Rate', '3.30%'],
    ],
  });

  const negativeVisitors = byName.get('negative visitors floor to 1')!;
  expect(negativeVisitors.live).toBe(false);
  expect(negativeVisitors.expected!.meta).toBe('Conversion Rate: 16500.00%');

  await page.goto(ROUTE);
  const details = page.locator('.cvr-technical');
  await details.locator('summary').click();
  await expect(details).toContainText('165.5 conversions from 5,000 visitors gives 3.31%');
  await expect(details).toContainText('Visitors row shows 5,001');
});

test('conversion-rate landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for conversion-rate stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/conversion-rate/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cvr-section')).toHaveCount(0);
});
