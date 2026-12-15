import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, inflation-calculator
// branch at lines 657-671) floors Today amount ($) and Years at 0 but
// does not floor Annual inflation (%), so a negative rate is accepted.
// It raises (1 + rate / 100) to Years once (annual discrete compounding)
// and returns one meta line plus two rows: Cost after inflation is
// amount x factor, Real purchasing power of fixed amount is
// amount / factor. Every money figure is money(): a literal "USD "
// prefix with Intl en-US two-decimal formatting. The meta line is
// `${money(amount)} -> ${money(purchasingPower)} today's power in
// ${years}y` -- its right-hand figure is buying power in today's money,
// not the future price, which appears only in the Cost after inflation
// row. There is no per-year table and no refusal path: an empty field
// arrives as null and reads as 0, then the floors above apply. Registry
// defaults are 1000 / 3.5 / 10 (src/tools/suite/registry.ts lines
// 3436-3451). Every expected meta line and row below comes from
// tests/fixtures/examples/inflation-calculator/cases.json, written by
// replicating that branch verbatim in
// .scratch/inflation-calculator-probe/probe.mjs.
const ROUTE = '/utilities-tools/inflation-calculator/';
const ACTION = 'Calculate Purchasing Power';
const TITLE = 'Inflation & Purchasing Power Calculator';
const casesFile = fileURLToPath(new URL('./fixtures/examples/inflation-calculator/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface InflationInput {
  amount: string;
  rate: string;
  years: string;
}

interface InflationCase {
  name: string;
  input: InflationInput;
  expected: { meta: string; rows: string[][] } | null;
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<InflationCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: InflationCase[] };
  return book.cases;
}

function byName(cases: InflationCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators for the fields: the guide steps repeat the same words.
// On the landing stage only Today amount ($) shows; Annual inflation (%)
// and Years are secondary and hidden until the first run opens the
// workspace, and that first submit also runs the calculation with the
// values entered so far, so open the stage first and wait for the
// spinbutton signal before touching the secondary fields. The run
// control is [data-wb-run] (the WorkbenchWorkflow submit button); this
// is a live tool, so edits in the workspace also schedule a run, and
// assertions below poll the meta/rows text until they settle.
const amountField = (page: Page) => page.getByRole('spinbutton', { name: 'Today amount ($)', exact: true });
const rateField = (page: Page) => page.getByRole('spinbutton', { name: 'Annual inflation (%)', exact: true });
const yearsField = (page: Page) => page.getByRole('spinbutton', { name: 'Years', exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

async function calculate(page: Page, input: InflationInput) {
  await amountField(page).fill(input.amount);
  if (!(await rateField(page).isVisible())) {
    await runButton(page).click();
    await expect(rateField(page)).toBeVisible();
  }
  await amountField(page).fill(input.amount);
  await rateField(page).fill(input.rate);
  await yearsField(page).fill(input.years);
  await runButton(page).click();
}

async function metaText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? null);
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectExact(page: Page, entry: InflationCase) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(entry.expected!.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected!.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('inflation-calculator landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  expect(cases.get('defaults unchanged 1000 at 3.5% for 10 years')!.expected!.meta).toBe(
    "USD 1,000.00 → USD 708.92 today's power in 10y",
  );

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/inflation-calculator\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['calculate-purchasing-power', 'worked-examples', 'how-purchasing-power-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs, and warn that the meta
  // line's right-hand figure is today's buying power, not future price.
  const steps = page.locator('.ic-steps');
  await expect(steps).toContainText('Today amount ($)');
  await expect(steps).toContainText('Annual inflation (%)');
  await expect(steps).toContainText('Years');
  await expect(steps).toContainText(ACTION);
  await expect(steps).toContainText("USD 1,000.00 → USD 708.92 today's power in 10y");
  await expect(steps).toContainText('Cost after inflation');
  await expect(steps).toContainText('Real purchasing power of fixed amount');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples are a table of separate probe-verified runs: the
  // defaults, five years, zero rate, a high rate over a long span, a
  // negative (deflation) rate and the hundred-year span.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('USD 1,410.60');
  await expect(examples).toContainText('USD 708.92');
  await expect(examples).toContainText('USD 1,187.69');
  await expect(examples).toContainText('USD 841.97');
  await expect(examples).toContainText('USD 17,449.40');
  await expect(examples).toContainText('USD 57.31');
  await expect(examples).toContainText('USD 904.38');
  await expect(examples).toContainText('USD 1,105.73');
  await expect(examples).toContainText('USD 31,191.41');
  await expect(examples).toContainText('USD 32.06');

  // The how section states the single-factor formula in both directions.
  const how = page.locator('section[aria-labelledby="how-purchasing-power-is-counted"]');
  await expect(how).toContainText('Cost after inflation');
  await expect(how).toContainText('Real purchasing power of fixed amount');
  await expect(how).toContainText('not financial advice');

  // Limits rows quote the floored/empty behaviour and the output shape.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText("USD 0.00 → USD 0.00 today's power in 0y");
  await expect(limits).toContainText('no year-by-year table');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.ic-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('in 100y');
  await expect(details).toContainText('maximum of 100');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('inflation-calculator replay with untouched defaults: 1000 at 3.5% for 10 years', async ({ page }) => {
  const cases = byName(await loadCases());
  const defaults = cases.get('defaults unchanged 1000 at 3.5% for 10 years')!;

  await page.goto(ROUTE);
  // Landing-stage submit opens the workspace and runs with the defaults.
  await runButton(page).click();
  await expectExact(page, defaults);
});

test('inflation-calculator replay: every live fixture case produces the exact meta line and rows', async ({ page }) => {
  test.setTimeout(240_000);
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await calculate(page, entry.input);
    await expectExact(page, entry);
  }
});

test('inflation-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for inflation-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/inflation-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ic-section')).toHaveCount(0);
});
