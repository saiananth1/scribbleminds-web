import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The developer-suite processor (src/tools/suite/dev-suite.ts,
// slug === 'number-base-converter' branch) trims and lowercases the Integer
// value, strips one leading 0x / 0b / 0o prefix, parses with
// parseInt(cleaned, base), then returns a `Decimal …` meta line plus a
// Base / Representation table that always carries all four rows (binary,
// octal, decimal, uppercase hex). Refusals throw `Invalid base-N integer.`
// naming the selected base. Every expected meta and row in
// tests/fixtures/examples/number-base-converter/cases.json comes from
// replicating that branch in
// .scratch/number-base-converter-probe/probe.mjs. The fixture is a test asset
// holding the processor's own outputs for fixed inputs, not a published
// example download.
const ROUTE = '/developer-tools/number-base-converter/';
const FIELD_LABEL = 'Integer value';
const BASE_LABEL = 'Input base';
const ERROR_SUFFIX = 'integer.';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/number-base-converter/cases.json', import.meta.url),
);

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;

interface ConversionCase {
  name: string;
  input: string;
  fromBase: string;
  meta?: string;
  rows?: string[][];
  error?: string;
}

interface CaseBook {
  cases: ConversionCase[];
  refusals: ConversionCase[];
}

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

// The landing stage shows the Integer value field, the Input base select and
// the run control up front: fill both controls, then run. Section-scoped
// locators keep the guide text quoting the same labels from colliding, and
// [data-wb-run] avoids the action name the guide steps also quote.
async function ensureStage(page: Page) {
  // Input base is a secondary control: hidden on the landing stage until the
  // first run opens the workspace (WorkbenchWorkflow sourceIds = [input]).
  if (!(await page.getByLabel(BASE_LABEL, { exact: true }).isVisible())) {
    await page.locator('[data-wb-run]').click();
    await expect(page.getByLabel(BASE_LABEL, { exact: true })).toBeVisible({ timeout: 20000 });
  }
}

async function convertFromLanding(page: Page, value: string, fromBase: string) {
  await ensureStage(page);
  await page.getByLabel(FIELD_LABEL, { exact: true }).fill(value);
  await page.getByLabel(BASE_LABEL, { exact: true }).selectOption(fromBase);
  await page.locator('[data-wb-run]').click();
}

async function expectConversion(page: Page, entry: ConversionCase) {
  await convertFromLanding(page, entry.input, entry.fromBase);
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta!);
  expect(await outputRows(page)).toEqual(entry.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

async function expectRefusal(page: Page, entry: ConversionCase) {
  await convertFromLanding(page, entry.input, entry.fromBase);
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText(entry.error!);
  expect(entry.error).toContain(ERROR_SUFFIX);
}

test('number-base-converter landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({
  page,
}) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    /\/developer-tools\/number-base-converter\/$/,
  );
  await expect(page.getByRole('heading', { name: 'Number Base Converter', level: 1 })).toBeVisible();

  for (const id of ['convert-one-integer', 'worked-example', 'choose-the-input-base', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and the fixed table shape; there is no
  // example download.
  const steps = page.locator('.nb-steps');
  await expect(steps).toContainText('Integer value');
  await expect(steps).toContainText('Convert Base');
  await expect(steps).toContainText('Input base');
  await expect(steps).toContainText('Base');
  await expect(steps).toContainText('Representation');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The Input base list is exactly the four coded values with Decimal first.
  const baseValues = await page.locator('select[name="fromBase"] option').evaluateAll((options) =>
    options.map((option) => (option as HTMLOptionElement).value),
  );
  expect(baseValues).toEqual(['10', '16', '2', '8']);

  // The worked example carries the probe-verified 42 conversion, cell for cell.
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('Decimal 42');
  await expect(example).toContainText('101010');
  await expect(example).toContainText('52');
  await expect(example).toContainText('2A');

  // The base-selection section names every option and the prefix behaviour.
  const choose = page.locator('section[aria-labelledby="choose-the-input-base"]');
  for (const text of ['Decimal (10)', 'Hexadecimal (16)', 'Binary (2)', 'Octal (8)', '0x', '0b', '0o']) {
    await expect(choose).toContainText(text);
  }

  // Limits state the verbatim refusal shape and the truncation behaviour.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Invalid base-2 integer.');
  await expect(limits).toContainText('Invalid base-16 integer.');
  await expect(limits).toContainText('42.9');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.nb-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('parseInt');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('9,007,199,254,740,991');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Number Base Converter', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('number-base-converter replay: fixture cases reproduce probe meta and all four rows', async ({ page }) => {
  test.setTimeout(120_000);
  const book = await loadCases();
  await page.goto(ROUTE);

  for (const entry of book.cases) {
    await expectConversion(page, entry);
  }
});

test('number-base-converter replay: invalid digits and empty input are refused with the verbatim error', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const book = await loadCases();
  await page.goto(ROUTE);

  for (const entry of book.refusals) {
    await expectRefusal(page, entry);
  }
});

test('number-base-converter landing reflows at tablet and desktop widths without horizontal scroll', async ({
  page,
}) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for number-base-converter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/number-base-converter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.nb-section')).toHaveCount(0);
});
