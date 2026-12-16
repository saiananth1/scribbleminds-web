import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-escape is a workbench tool (suite 'data'): its only field is the
// "Raw string" textarea and its run button is [data-wb-run] labelled
// "Escape String". The processor (src/tools/suite/data-suite.ts json-escape
// branch, lines 477-484) is a single call, JSON.stringify(input) on the raw
// textarea value: the output is always a complete quoted JSON string literal
// (surrounding quotes included, no meta line, no downloads). JSON.stringify
// escapes " and \, uses the short escapes \b \f \n \r \t, writes other
// U+0000-U+001F controls as \u00XX, passes DEL and all non-ASCII characters
// through literally, never escapes / or ', and writes a lone surrogate as
// \ud800. Every expected string below comes from
// tests/fixtures/examples/json-escape/cases.json, written by replicating
// that branch verbatim in .scratch/json-escape-probe/probe.mjs.
//
// live:false cases are function-level truth recorded in the fixture only:
// a CRLF/CR pair and the C0 controls, backspace, form feed, DEL and a lone
// surrogate cannot be replayed through a textarea (a textarea value
// normalises CR and CRLF to LF, and the rest cannot be typed). The replay
// below therefore uses live cases only, which are LF-only for line breaks.
const ROUTE = '/data-tools/json-escape/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-escape/cases.json', import.meta.url));

interface EscapeCase {
  name: string;
  live: boolean;
  input: string;
  expected: string;
  inputCodePoints?: string[];
}

interface CaseBook {
  workedInput: string;
  workedOutput: string;
  htmlInput: string;
  htmlOutput: string;
  cases: EscapeCase[];
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

const inputField = (page: Page) => page.getByLabel('Raw string', { exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

// Staging guard: the Raw string field is primary, but if it is hidden
// behind the landing stage, the first run click opens the workspace
// (running the empty input, which yields "" and is then replaced), after
// which the field is visible to fill.
async function escapeString(page: Page, input: string) {
  if (!(await inputField(page).isVisible())) {
    await runButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(input);
  await runButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in the exact backslash sequences this tool prints.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, expected: string) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('json-escape landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/data-tools/json-escape/');
});

test('json-escape replay: every live case produces the exact quoted literal through the real controls', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  // live:true only. The CRLF case is function-level truth in the fixture:
  // a textarea normalises CR/CRLF to LF, so live line breaks here are LF.
  const cases = (await loadCases()).cases.filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await escapeString(page, entry.input);
    await expectExactOutput(page, entry.expected);
    // The processor returns no meta line for this tool.
    await expect(page.locator('[data-wb-meta]')).toBeHidden();
  }

  // Text result: Copy output is offered, no download link anywhere.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('json-escape landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-escape stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-escape/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.je-section')).toHaveCount(0);
});
