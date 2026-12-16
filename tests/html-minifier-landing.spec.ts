import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-suite.ts, html-minifier branch at
// lines 705-712, html ternary at line 709) is a hand-rolled regex chain,
// not a library call:
//   .replace(/<!--[\s\S]*?-->/g, '')
//   .replace(/>\s+</g, '><')
//   .replace(/\s{2,}/g, ' ')
//   .trim()
// returning { meta: `Minified ${input.length} → ${min.length} chars.`,
// text, format: 'code' }. Because no HTML is parsed, every comment
// including conditional ones goes, whitespace between > and < is deleted
// even between inline elements, only runs of 2+ whitespace collapse (a
// single newline or tab in text survives), attribute quotes and optional
// tags are kept, script/style/pre/textarea content and attribute values
// are unprotected (a // line comment in a script swallows the next line,
// pre content flattens), invalid HTML is minified best-effort (never
// refused), and empty input yields empty code text. The meta line counts
// are dynamic, so each case in the fixture book carries its own meta.
// Every expected output below comes from
// tests/fixtures/examples/html-minifier/cases.json, written by replicating
// that branch verbatim in .scratch/html-minifier-probe/probe.mjs
// (all-ASCII cases, so the probed char counts equal the byte counts).
const ROUTE = '/developer-tools/html-minifier/';
const ACTION = 'Minify HTML';
const TITLE = 'HTML Markup Minifier';
const casesFile = fileURLToPath(new URL('./fixtures/examples/html-minifier/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

// Names whose cases are replayed in the dedicated damage/empty test rather
// than the main minification replay.
const DAMAGE_EMPTY_NAMES = [
  'invalid missing closing tags',
  'invalid plain text',
  'unterminated comment passes through',
  'space between inline elements removed',
  'newline between inline tags removed',
  'pre content flattened',
  'textarea content flattened',
  'script line comment swallows next line',
  'script string space run collapsed',
  'style content runs collapsed but css kept',
  'conditional comment removed',
  'comment between words merges them',
  'comment markers inside attribute value removed',
  'angle brackets inside attribute value joined',
  'attribute value space runs collapsed',
  'whitespace-only input',
  'empty input',
] as const;

interface HtmlCase {
  name: string;
  input: string;
  expected: string | null;
  error: string | null;
  format: string;
  meta: string;
  live: boolean;
}

async function loadCases(): Promise<HtmlCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: HtmlCase[] };
  return book.cases;
}

function byName(cases: HtmlCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. HTML markup
// is the only field; if it is hidden behind the landing stage, the first
// Minify HTML click opens the workspace before filling it.
const inputField = (page: Page) => page.getByRole('textbox', { name: 'HTML markup', exact: true });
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
// the single newline this minifier keeps in text and inside pre/script
// output, and the ones it removes between > and <. Null until the first
// run renders a <pre>, so an expected empty output cannot pass on the
// placeholder that is present before any run.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function expectExactOutput(page: Page, entry: HtmlCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  // The branch always returns code text with a per-run Minified N → M meta.
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('html-minifier landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/html-minifier/');
});

test('html-minifier replay: formatted, document, attribute, comment and already-minified HTML produce the exact output', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const damageEmpty = new Set<string>(DAMAGE_EMPTY_NAMES);
  const cases = (await loadCases()).filter(
    (entry) => entry.live && entry.expected !== null && !damageEmpty.has(entry.name),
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

test('html-minifier defines no refusal or protection: invalid HTML and unprotected content are minified damaged and empty input yields empty code text', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  // Empty-output cases run last so a stale empty output cannot mask a miss.
  for (const name of DAMAGE_EMPTY_NAMES) {
    const entry = cases.get(name)!;
    await minify(page, entry.input);
    await expectExactOutput(page, entry);
    expect(entry.error).toBeNull();
  }
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('html-minifier landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for html-minifier stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/html-minifier/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hm-section')).toHaveCount(0);
});
