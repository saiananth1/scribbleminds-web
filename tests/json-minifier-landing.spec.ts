import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-minifier is a workbench tool (suite 'data'): its only field is the
// "Formatted JSON" textarea and its run button is [data-wb-run] labelled
// "Minify JSON". The processor (src/tools/suite/data-suite.ts lines
// 438-442, input coerced with String(values.input || '') at line 238 and
// never trimmed) parses with JSON.parse (no try/catch, so parse failures
// surface the engine message verbatim with no tool prefix) and prints with
// JSON.stringify(parsed) and no indent argument. It returns text plus a
// `${out.length.toLocaleString()} chars` meta line — output length only, in
// characters not bytes — and no downloads, so the workbench offers Copy
// output. Every expected string below comes from
// tests/fixtures/examples/json-minifier/cases.json, written by replicating
// that branch verbatim in .scratch/json-minifier-probe/probe.mjs. The
// live:false error case (BOM-prefixed text, refused because nothing strips
// the BOM before JSON.parse) is documented in the probe and not replayed
// through the textarea.
const ROUTE = '/data-tools/json-minifier/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-minifier/cases.json', import.meta.url));

interface MinCase {
  name: string;
  live: boolean;
  input: string;
  expected: string;
  meta: string;
  inputChars: number;
  outputChars: number;
  inputBytes: number;
  outputBytes: number;
}

interface ErrorCase {
  name: string;
  input: string;
  live?: boolean;
  nodeError?: string;
}

interface CaseBook {
  workedInput: string;
  workedOutput: string;
  workedMeta: string;
  workedInputChars: number;
  workedOutputChars: number;
  workedInputBytes: number;
  workedOutputBytes: number;
  cases: MinCase[];
  errorCases: ErrorCase[];
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

function byName(cases: MinCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const inputField = (page: Page) => page.getByLabel('Formatted JSON', { exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

// Staging guard: the Formatted JSON field is primary, but if it is hidden
// behind the landing stage, the first run click opens the workspace
// (running the empty input, which errors and is then replaced), after
// which the field is visible to fill.
async function minify(page: Page, input: string) {
  if (!(await inputField(page).isVisible())) {
    await runButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(input);
  await runButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the single-line compact output this tool always prints.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, entry: MinCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('json-minifier landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/data-tools/json-minifier/');
});

test('json-minifier replay: every live case produces the exact compact JSON through the real controls', async ({ page }) => {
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
    await minify(page, entry.input);
    await expectExactOutput(page, entry);
  }

  // Text result: Copy output is offered, no download link anywhere.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('json-minifier refuses invalid JSON with the browser JSON.parse message verbatim and no prefix', async ({ page }) => {
  const book = await loadCases();

  await page.goto(ROUTE);
  for (const entry of book.errorCases.filter((e) => e.live !== false)) {
    await minify(page, entry.input);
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

test('json-minifier landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-minifier stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-minifier/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.jm-guide')).toHaveCount(0);
});
