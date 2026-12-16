import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-unescape is a workbench tool (suite 'data'): its only field is the
// "Escaped JSON string" textarea and its run button is [data-wb-run] labelled
// "Unescape String". The processor (src/tools/suite/data-suite.ts
// json-unescape branch, lines 477-482) trims the input, runs JSON.parse on
// it directly when it starts with a double quote, otherwise wraps it in
// double quotes first, and returns the parsed string as raw text (no meta
// line, no downloads, no surrounding quotes in the output). It decodes
// \" \\ \/ \b \f \n \r \t and \uXXXX including surrogate pairs, exactly as
// JSON.parse does, and throws on anything else: the workbench client shows
// the thrown message verbatim in [data-wb-error] on an explicit run
// (src/tools/workbench-client.ts lines 247-250). Every expected string
// below comes from tests/fixtures/examples/json-unescape/cases.json,
// written by replicating that branch verbatim in
// .scratch/json-unescape-probe/probe.mjs.
//
// live:false cases are function-level truth recorded in the fixture only:
// \b, \f and \r decode to control characters that cannot be seen in the
// output preview, and the SyntaxError cases (\x, a trailing backslash, a
// real line feed inside quotes) carry Node's message wording, which
// differs between engines. The invalid-escape case is replayed live
// separately below, with the expected message recomputed in the browser
// running the test so the wording always matches that engine.
const ROUTE = '/data-tools/json-unescape/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-unescape/cases.json', import.meta.url));

interface UnescapeCase {
  name: string;
  live: boolean;
  input: string;
  expected?: string;
  error?: { name: string; message: string };
}

interface CaseBook {
  workedInput: string;
  workedOutput: string;
  unicodeInput: string;
  unicodeOutput: string;
  cases: UnescapeCase[];
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

const inputField = (page: Page) => page.getByLabel('Escaped JSON string', { exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

// Staging guard: the Escaped JSON string field is primary, but if it is
// hidden behind the landing stage, the first run click opens the workspace
// (running the empty input, which yields empty text and is then replaced),
// after which the field is visible to fill.
async function unescapeString(page: Page, input: string) {
  if (!(await inputField(page).isVisible())) {
    await runButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(input);
  await runButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the exact line breaks, tabs and backslashes this tool restores.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, expected: string) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

// Recompute the parse error in this browser with the processor's own
// trim-and-maybe-wrap logic, so the expected wording matches the engine
// that produced the message shown by the tool.
async function browserParseMessage(page: Page, input: string): Promise<string> {
  const message = await page.evaluate((raw: string) => {
    const trimmed = raw.trim();
    try {
      JSON.parse(trimmed.startsWith('"') ? trimmed : '"' + trimmed + '"');
      return null;
    } catch (err) {
      return (err as Error).message;
    }
  }, input);
  expect(message).toBeTruthy();
  return message as string;
}

test('json-unescape landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/data-tools/json-unescape/');
});

test('json-unescape replay: every live case produces the exact raw text through the real controls', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  // live:true only. The \b, \f and \r cases decode to unseen control
  // characters and the three error cases carry engine-specific wording;
  // both kinds stay function-level truth in the fixture. The \x error is
  // replayed in the next test with a browser-recomputed message.
  const cases = (await loadCases()).cases.filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    expect(entry.expected, entry.name).toBeDefined();
    await unescapeString(page, entry.input);
    await expectExactOutput(page, entry.expected as string);
    // The processor returns no meta line for this tool.
    await expect(page.locator('[data-wb-meta]')).toBeHidden();
  }

  // Text result: Copy output is offered, no download link anywhere.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('json-unescape replay: an invalid escape shows the browser parser message verbatim', async ({ page }) => {
  test.setTimeout(120_000);
  const book = await loadCases();
  const entry = book.cases.find((candidate) => candidate.error && candidate.input.includes('\\x'));
  expect(entry, 'fixture carries an invalid-escape error case').toBeDefined();
  const invalid = entry as UnescapeCase;

  await page.goto(ROUTE);
  await unescapeString(page, invalid.input);
  const errorEl = page.locator('[data-wb-error]');
  try {
    await expect(errorEl).toBeVisible({ timeout: 5_000 });
  } catch {
    // A silent live run after typing can finish first and swallow its own
    // error; one more explicit run surfaces it.
    await runButton(page).click();
    await expect(errorEl).toBeVisible({ timeout: 20_000 });
  }
  await expect(errorEl).toHaveText(await browserParseMessage(page, invalid.input));
});

test('json-unescape landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-unescape stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-unescape/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ju-section')).toHaveCount(0);
});
