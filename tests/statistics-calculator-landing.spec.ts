import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/data-suite.ts, statistics-calculator
// branch at lines 411-436) pulls every run of digits (optional decimal
// part, optional leading minus) out of the text with
// /-?\d+(?:\.\d+)?/g, sorts a copy ascending, and returns a meta line
// plus a Statistic / Value table: Count, Sum, Mean (Average), Median
// (middle sorted value, or the average of the two middle values for an
// even count), Min / Max, Std. Deviation (pop) — squared distances from
// the mean divided by Count, never Count − 1 — and 95th Percentile
// (P95) by nearest rank at position ceil(0.95 × Count) in the sorted
// list. There is no mode, range, variance row or sample-divisor option.
// Sum, Mean, Median and Std. Deviation show at most four decimals with
// trailing zeros dropped; Min / Max and P95 show the entered value
// itself. Input with no digits is refused with "Enter numbers
// separated by commas, spaces, or newlines." Every expected meta line
// and table below comes from
// tests/fixtures/examples/statistics-calculator/cases.json, written by
// replicating that branch verbatim in
// .scratch/statistics-calculator-probe/probe.mjs.
const ROUTE = '/data-tools/statistics-calculator/';
const ACTION = 'Calculate Stats';
const TITLE = 'Dataset Statistics Calculator';
const FIELD_LABEL = 'Numbers (comma, space, or newline separated)';
const casesFile = fileURLToPath(new URL('./fixtures/examples/statistics-calculator/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface StatExpected {
  meta: string;
  rows: string[][];
}

interface StatCase {
  name: string;
  input: string;
  expected: StatExpected | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<StatCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: StatCase[] };
  return book.cases;
}

function byName(cases: StatCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. The tool
// has a single primary text field, so it is expected to show on the
// landing stage directly; the visibility guard only fires if the stage
// ever hides it until the first Calculate Stats click.
const numbersField = (page: Page) => page.getByRole('textbox', { name: FIELD_LABEL, exact: true });
const calculateButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function calculate(page: Page, input: string) {
  if (!(await numbersField(page).isVisible())) {
    await calculateButton(page).click();
    await expect(numbersField(page)).toBeVisible();
  }
  await numbersField(page).fill(input);
  await calculateButton(page).click();
}

async function metaText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? null);
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectExactStats(page: Page, entry: StatCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('statistics-calculator landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  expect(cases.get('even count sample')!.expected!.meta).toBe('Analyzed 8 numeric value(s).');

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/statistics-calculator\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['enter-the-numbers', 'worked-examples', 'how-each-statistic-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.sc-steps');
  await expect(steps).toContainText(FIELD_LABEL);
  await expect(steps).toContainText('Calculate Stats');
  await expect(steps).toContainText('Count');
  await expect(steps).toContainText('Sum');
  await expect(steps).toContainText('Mean (Average)');
  await expect(steps).toContainText('Median');
  await expect(steps).toContainText('Min / Max');
  await expect(steps).toContainText('Std. Deviation (pop)');
  await expect(steps).toContainText('95th Percentile (P95)');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs: even count with an
  // averaged median, odd count entered out of order, repeated values with
  // population deviation exactly 2, and the single-value case.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('36.75');
  await expect(examples).toContainText('36.5');
  await expect(examples).toContainText('16.9982');
  await expect(examples).toContainText('Analyzed 8 numeric value(s).');
  await expect(examples).toContainText('2.8');
  await expect(examples).toContainText('Std. Deviation (pop) 2');
  await expect(examples).toContainText('Analyzed 1 numeric value(s).');
  await expect(examples).toContainText('42 / 42');

  // The counting section states the population divisor and nearest-rank P95.
  const how = page.locator('section[aria-labelledby="how-each-statistic-is-counted"]');
  await expect(how).toContainText('never by Count − 1');
  await expect(how).toContainText('nearest-rank');

  // Limits rows quote the refusal and the thousands-comma reading.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Enter numbers separated by commas, spaces, or newlines.');
  await expect(limits).toContainText('1,000');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.sc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('2.1381');
  await expect(details).toContainText('0.00001 / 0.00002');
  await expect(details).toContainText('1.6667');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('statistics-calculator replay: every fixture dataset produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(180_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await calculate(page, entry.input);
    await expectExactStats(page, entry);
  }
});

test('statistics-calculator refuses digit-free input with the published message', async ({ page }) => {
  const cases = (await loadCases()).filter((entry) => entry.error !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await calculate(page, entry.input);
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(entry.error!);
  }
});

test('statistics-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for statistics-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/statistics-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.sc-section')).toHaveCount(0);
});
