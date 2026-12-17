import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-extras.ts, http-headers-reference
// branch, lines 418-422) filters a fixed 16-row HTTP_HEADERS table
// (lines 35-52): q = input.toLowerCase() with NO trim, then keeps rows
// where `${n} ${d}`.toLowerCase().includes(q) (all rows when q is
// empty), and returns meta `${count} header(s).` plus rows headed
// Header / Purpose. There is no throw in the branch: blank returns all
// 16 rows and an unknown query returns the header row only, both with
// no error. Because the query is not trimmed, padded text
// ("  cache  ", "   ") returns 0 rows while a single space returns all
// 16. Every expected meta/rows pair below comes from
// tests/fixtures/examples/http-headers-reference/cases.json, written by
// .scratch/http-headers-reference-probe/probe.mjs, which parses the
// HTTP_HEADERS literal from source and replicates that branch (16 coded
// entries probed). Quirks the replay pins down: "content" returns the
// three Content-* rows, "etag" also matches If-None-Match through its
// purpose, "date" finds only If-Modified-Since, and common uncoded
// headers location/Set-Cookie/WWW-Authenticate/
// Access-Control-Allow-Origin/Accept-Encoding find nothing.
const ROUTE = '/developer-tools/http-headers-reference/';
const ACTION = 'Search HTTP headers';
const TITLE = 'Search HTTP headers';
const casesFile = fileURLToPath(new URL('./fixtures/examples/http-headers-reference/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface HeaderCase {
  name: string;
  input: { query: string };
  expected: { meta: string; rows: string[][] };
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<HeaderCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: HeaderCase[] };
  return book.cases;
}

function byName(cases: HeaderCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. The single
// Header name or keyword field is the primary field; if it is not visible on
// arrival, open the stage with Search HTTP headers first.
const queryField = (page: Page) => page.getByRole('textbox', { name: 'Header name or keyword', exact: true });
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

async function expectExactResult(page: Page, entry: HeaderCase) {
  await expect
    .poll(async () => page.locator('[data-wb-meta]').textContent(), { timeout: 20_000 })
    .toBe(entry.expected.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('http-headers-reference landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/http-headers-reference/');
});

test('http-headers-reference replay: header words, purpose words, casing, padding and substring edges produce exact rows', async ({ page }) => {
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

test('http-headers-reference defines no error for blank, padded or unknown text: blank lists all 16, padded and unknown list none', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  for (const name of [
    'empty query returns full table',
    'whitespace-only three spaces returns header only (no trim)',
    'padded cache with surrounding spaces returns header only (no trim)',
    'unknown query returns header only',
    'common but uncoded Location finds nothing',
  ]) {
    const entry = cases.get(name)!;
    await lookup(page, entry.input.query);
    await expectExactResult(page, entry);
    await expect(page.locator('[data-wb-error]')).toBeHidden();
  }
});

test('http-headers-reference landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for http-headers-reference stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/http-headers-reference/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hh-section')).toHaveCount(0);
});
