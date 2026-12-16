import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-sort-keys is a workbench tool (suite 'data'): its only field is the
// "JSON object" textarea and its run button is "Sort Keys". The processor
// (src/tools/suite/data-suite.ts sortJsonKeys helper lines 80-90 and the
// branch at lines 438-442) parses with JSON.parse (no try/catch, so parse
// failures surface the engine message verbatim with no tool prefix),
// recursively rebuilds every object with its keys in default .sort() order
// (UTF-16 code units, overriding nothing for integer-like keys, which
// JavaScript lists first in numeric order regardless of insertion), maps
// arrays through the same recursion without reordering their elements, and
// prints with JSON.stringify(sorted, null, 2) plus a "<length> chars" meta
// line. Every expected string below comes from
// tests/fixtures/examples/json-sort-keys/cases.json, written by replicating
// that branch verbatim in .scratch/json-sort-keys-probe/probe.mjs.
const ROUTE = '/data-tools/json-sort-keys/';
const ACTION = 'Sort Keys';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-sort-keys/cases.json', import.meta.url));

interface SortCase {
  name: string;
  live: boolean;
  input: string;
  expected: string;
}

interface ErrorCase {
  name: string;
  input: string;
  nodeError?: string;
}

interface CaseBook {
  workedInput: string;
  workedOutput: string;
  cases: SortCase[];
  errorCases: ErrorCase[];
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

function byName(cases: SortCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const inputField = (page: Page) => page.getByLabel('JSON object', { exact: true });
const sortButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

// Staging guard: the JSON object field is primary, but if it is hidden
// behind the landing stage, the first Sort Keys click opens the workspace
// (running the empty input, which errors and is then replaced), after which
// the field is visible to fill.
async function sortKeys(page: Page, input: string) {
  if (!(await inputField(page).isVisible())) {
    await sortButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(input);
  await sortButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the two-space indent this tool always prints.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, expected: string) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect.poll(async () => (await page.locator('[data-wb-meta]').textContent())?.trim() ?? '', { timeout: 20_000 })
    .toBe(`${expected.length.toLocaleString()} chars`);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('json-sort-keys landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/data-tools/json-sort-keys/');
});

test('json-sort-keys replay: every live case produces the exact sorted JSON through the real controls', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).cases.filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await sortKeys(page, entry.input);
    await expectExactOutput(page, entry.expected);
  }

  // Text result: Copy output is offered, no download link anywhere.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('json-sort-keys refuses invalid JSON with the browser JSON.parse message verbatim and no prefix', async ({ page }) => {
  const book = await loadCases();

  await page.goto(ROUTE);
  for (const entry of book.errorCases) {
    await sortKeys(page, entry.input);
    // The processor adds no wording of its own: the alert is exactly the
    // message this browser's JSON.parse raises for the same text, recomputed
    // in-page rather than hard-coding one engine version's phrasing.
    const expectedMessage = await page.evaluate((src: string) => {
      try {
        JSON.parse(src);
        return null;
      } catch (err) {
        return (err as Error).message;
      }
    }, entry.input);
    expect(expectedMessage, entry.name).toBeTruthy();
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(expectedMessage!);
    await expect(inputField(page)).toHaveValue(entry.input);
  }
});

test('json-sort-keys landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-sort-keys stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-sort-keys/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.sk-section')).toHaveCount(0);
});
