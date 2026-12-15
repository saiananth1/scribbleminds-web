import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-schema is a jelly workbench tool (suite 'data'): its only field is the
// single "Input text" textarea (jelly label for field id `input`,
// src/tools/suite/registry.ts FIELD_LABELS_JELLY) and it runs via
// [data-wb-run]. The processor (src/tools/suite/data-extras.ts json-schema
// branch, lines 221-242) parses with JSON.parse inside try/catch and throws
// the fixed 'Enter valid JSON to infer a schema.' on failure, then infers
// recursively: arrays describe the FIRST element only plus minItems equal to
// the length, objects list every key in properties and required (at every
// level), whole numbers are integer and fractional numbers are number, null
// is null. It prepends $schema draft 2020-12 and prints with
// JSON.stringify(schema, null, 2), meta 'Inferred JSON Schema (draft
// 2020-12).', and returns a schema.json download. The guide itself carries
// no example download; the workbench download link is asserted in replay.
// Every expected string comes from
// tests/fixtures/examples/json-schema/cases.json, written by replicating
// that branch verbatim in .scratch/json-schema-probe/probe.mjs.
const ROUTE = '/data-tools/json-schema/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-schema/cases.json', import.meta.url));

interface SchemaCase {
  name: string;
  live: boolean;
  input: string;
  expected: string;
}

interface ErrorCase {
  name: string;
  input: string;
  error: string;
}

interface CaseBook {
  meta: string;
  downloadFilename: string;
  workedInput: string;
  workedOutput: string;
  cases: SchemaCase[];
  errorCases: ErrorCase[];
}

const BANNED_PHRASES =
  /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local|never leaves your browser|not uploaded/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

function byName(cases: SchemaCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const inputField = (page: Page) => page.getByRole('textbox', { name: 'Input text', exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

// Staging guard: the Input text field is primary, but if it is hidden behind
// the landing stage, the first run click opens the workspace (running the
// empty input, which errors and is then replaced), after which the field is
// visible to fill.
async function infer(page: Page, input: string) {
  if (!(await inputField(page).isVisible())) {
    await runButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(input);
  await runButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the two-space indent this tool always prints.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, expected: string, meta: string) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect(page.locator('[data-wb-meta]')).toHaveText(meta, { timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('json-schema landing presents the guide without trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();
  const cases = byName(book.cases);
  const arrays = cases.get('array of objects uses only the first element, later keys are invisible')!;

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/json-schema\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('JSON Schema');

  for (const id of ['infer-a-schema', 'worked-examples', 'what-each-value-becomes', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; the guide itself carries no trust phrases
  // and no example download (the workbench schema.json download offered after
  // a run is asserted in the replay test below).
  const steps = page.locator('.js-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('JSON Schema');
  await expect(steps).toContainText('Copy output');
  await expect(steps).toContainText('Download schema.json');
  await expect(page.locator('.js-guide a[href^="/examples/"], .js-guide [download]')).toHaveCount(0);
  await expect(page.locator('.js-guide')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified before/after text exactly.
  const inputs = await page.locator('.js-input').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(inputs).toEqual([book.workedInput, arrays.input]);
  const outputs = await page.locator('.js-output').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(outputs).toEqual([book.workedOutput, arrays.expected]);

  const inference = page.locator('section[aria-labelledby="what-each-value-becomes"]');
  await expect(inference).toContainText('first element only');
  await expect(inference).toContainText('minItems');
  await expect(inference).toContainText('integer');
  await expect(inference).toContainText('no format guessed');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Every sampled key is required');
  await expect(limits).toContainText('Later array elements are not described');
  await expect(limits).toContainText('Enter valid JSON to infer a schema.');

  // Detail stays in a single closed disclosure.
  const details = page.locator('.js-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('JSON.stringify(schema, null, 2)');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('Number.isInteger');

  // Visible FAQs and structured data align 1:1 when FAQs exist.
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  if (visibleQuestions.length > 0) {
    const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
    expect(faqNode).toBeTruthy();
    expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
    expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);
  } else {
    expect(faqNode).toBeUndefined();
  }

  expect(uploads).toEqual([]);
});

test('json-schema replay: every live case produces the exact inferred schema through the real controls', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();
  const cases = book.cases.filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await infer(page, entry.input);
    await expectExactOutput(page, entry.expected, book.meta);
  }

  // The processor returns a schema.json blob, so the workbench offers Copy
  // output plus a Download schema.json link (workbench-client downloads).
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  const download = page.locator('[data-wb-actions]').getByRole('link', { name: `Download ${book.downloadFilename}`, exact: true });
  await expect(download).toBeVisible();
  await expect(download).toHaveAttribute('download', book.downloadFilename);
  expect(uploads).toEqual([]);
});

test('json-schema refuses invalid JSON with the fixed tool message verbatim', async ({ page }) => {
  const book = await loadCases();

  await page.goto(ROUTE);
  for (const entry of book.errorCases) {
    await infer(page, entry.input);
    // The branch discards the JSON.parse engine message and throws this one
    // fixed sentence (data-extras.ts:226); the alert is exactly that text.
    await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-wb-error]')).toHaveText(entry.error);
    await expect(inputField(page)).toHaveValue(entry.input);
  }
});

test('json-schema landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-schema stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-schema/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.js-section')).toHaveCount(0);
});
