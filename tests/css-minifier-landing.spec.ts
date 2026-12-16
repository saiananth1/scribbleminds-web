import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-suite.ts, css-minifier branch at
// lines 705-712) is a hand-rolled regex chain, not a library call:
//   .replace(/\/\*[\s\S]*?\*\//g, '')
//   .replace(/\s+/g, ' ')
//   .replace(/\s*([{}:;,])\s*/g, '$1')
//   .trim()
// returning { meta: `Minified ${input.length} → ${min.length} chars.`,
// text, format: 'code' }. Because no CSS is parsed, there is no colour
// shortening (#ffffff stays), no zero-unit stripping (0px stays), no
// trailing-semicolon removal (; } stays), all comments including /*! go,
// strings and url() values are minified as if they were code, a space
// before a selector colon is removed (changing what the selector means),
// invalid CSS is minified best-effort (never refused), and empty input
// yields empty code text. The meta line counts are dynamic, so each case
// in the fixture book carries its own meta. Every expected output below
// comes from tests/fixtures/examples/css-minifier/cases.json, written by
// replicating that branch verbatim in
// .scratch/css-minifier-probe/probe.mjs (all-ASCII cases, so the probed
// char counts equal the byte counts).
const ROUTE = '/developer-tools/css-minifier/';
const ACTION = 'Minify CSS';
const TITLE = 'CSS Stylesheet Minifier';
const casesFile = fileURLToPath(new URL('./fixtures/examples/css-minifier/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

// Names whose cases are replayed in the dedicated invalid/empty test rather
// than the main minification replay.
const INVALID_EMPTY_NAMES = [
  'invalid missing closing brace',
  'invalid plain text',
  'unterminated comment passes through',
  'string containing braces and colon',
  'descendant pseudo-class space removed',
  'comment markers inside string removed',
  'whitespace-only input',
  'empty input',
] as const;

interface CssCase {
  name: string;
  input: string;
  expected: string | null;
  error: string | null;
  format: string;
  meta: string;
  live: boolean;
}

async function loadCases(): Promise<CssCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: CssCase[] };
  return book.cases;
}

function byName(cases: CssCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. CSS source is
// the only field; if it is hidden behind the landing stage, the first
// Minify CSS click opens the workspace before filling it.
const inputField = (page: Page) => page.getByRole('textbox', { name: 'CSS source', exact: true });
const minifyButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function minify(page: Page, input: string) {
  if (!(await inputField(page).isVisible())) {
    await minifyButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(input);
  await minifyButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation would hide
// the spaces this minifier keeps (descendant combinators, calc() operators)
// and the ones it removes around {}:;,. Null until the first run renders a
// <pre>, so an expected empty output cannot pass on the placeholder that is
// present before any run.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function expectExactOutput(page: Page, entry: CssCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  // The branch always returns code text with a per-run Minified N → M meta.
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('css-minifier landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/css-minifier/');
});

test('css-minifier replay: formatted, media, calc, combinator, comment and already-minified CSS produce the exact output', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const invalidEmpty = new Set<string>(INVALID_EMPTY_NAMES);
  const cases = (await loadCases()).filter(
    (entry) => entry.live && entry.expected !== null && !invalidEmpty.has(entry.name),
  );

  await page.goto(ROUTE);
  for (const entry of cases) {
    await minify(page, entry.input);
    await expectExactOutput(page, entry);
  }

  // Code text result: Copy output is offered and no download link is produced.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('css-minifier defines no refusal: invalid CSS is minified damaged and empty input yields empty code text', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  // Empty-output cases run last so a stale empty output cannot mask a miss.
  for (const name of INVALID_EMPTY_NAMES) {
    const entry = cases.get(name)!;
    await minify(page, entry.input);
    await expectExactOutput(page, entry);
    expect(entry.error).toBeNull();
  }
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('css-minifier landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for css-minifier stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/css-minifier/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cm-section')).toHaveCount(0);
});
