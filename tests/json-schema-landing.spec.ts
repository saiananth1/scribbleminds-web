import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

test('json-schema landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/data-tools/json-schema/');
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
