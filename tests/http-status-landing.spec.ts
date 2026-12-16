import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-suite.ts, http-status branch,
// lines 644-667) filters a fixed 17-row CODES table: q =
// input.trim().toLowerCase(), then keeps rows where
// `${c} ${t} ${d}`.toLowerCase().includes(q) (all rows when q is empty
// after trimming), and returns meta `${count} matching status
// code(s)` plus rows headed Code / Status / Meaning. There is no
// throw in the branch: blank or whitespace-only returns all 17 rows
// and an unknown code/word returns the header row only, both with no
// error. Because the query IS trimmed, padded text ("  429  ") still
// matches, while internal double spacing ("404  Not") does not.
// Every expected meta/rows pair below comes from
// tests/fixtures/examples/http-status/cases.json, written by
// .scratch/http-status-probe/probe.mjs, which parses the CODES
// literal from source and replicates that branch (17 coded entries
// probed). Quirks the replay pins down: there is no class filter
// ("5xx"/"4xx" match nothing, "50" and "40" are plain substrings of
// the code text), a single "2" returns seven rows including 302 and
// 502, "auth" returns both 401 and 403, and uncoded codes such as
// 100, 202, 405, 418 and 501 find nothing.
const ROUTE = '/developer-tools/http-status/';
const ACTION = 'Lookup Status';
const TITLE = 'HTTP Status Code Reference Lookup';
const casesFile = fileURLToPath(new URL('./fixtures/examples/http-status/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface HttpStatusCase {
  name: string;
  input: { query: string };
  expected: { meta: string; rows: string[][] };
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<HttpStatusCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: HttpStatusCase[] };
  return book.cases;
}

function byName(cases: HttpStatusCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. The
// single text field is the primary field; if it is not visible on
// arrival, open the stage with Lookup Status first.
const queryField = (page: Page) =>
  page.getByRole('textbox', { name: 'Code or keyword (or blank for full table)', exact: true });
const lookupButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function lookup(page: Page, query: string) {
  if (!(await queryField(page).isVisible().catch(() => false))) {
    await lookupButton(page).click();
    await expect(queryField(page)).toBeVisible();
  }
  await queryField(page).fill(query);
  await lookupButton(page).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectExactResult(page: Page, entry: HttpStatusCase) {
  await expect
    .poll(async () => page.locator('[data-wb-meta]').textContent(), { timeout: 20_000 })
    .toBe(entry.expected.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('http-status landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/http-status/');
});

test('http-status replay: codes, name words, meaning words, casing, padding and substring edges produce exact rows', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await lookup(page, entry.input.query);
    await expectExactResult(page, entry);
  }

  // Rows result: no download link is produced for the table output.
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('http-status defines no error for blank, unknown, uncoded-code or class text: blank lists all 17, the rest list none', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  for (const name of [
    'empty query returns full table',
    'whitespace-only query returns full table (trimmed empty)',
    'unknown code 999 returns header only',
    'uncoded code 418 returns header only',
    'uncoded code 202 returns header only',
    'class text 5xx is not a filter and finds nothing',
    'class text 4xx is not a filter and finds nothing',
    'double space inside text finds nothing',
    'unknown text returns header only',
  ]) {
    const entry = cases.get(name)!;
    await lookup(page, entry.input.query);
    await expectExactResult(page, entry);
    await expect(page.locator('[data-wb-error]')).toBeHidden();
  }
});

test('http-status landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for http-status stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/http-status/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hs-section')).toHaveCount(0);
});
