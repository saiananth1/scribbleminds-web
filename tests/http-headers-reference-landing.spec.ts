import { expectPublicGuide } from './public-guide';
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
const ACTION = 'HTTP Headers Reference';
const TITLE = 'HTTP Headers Reference';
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
// Input text field is the primary field; if it is not visible on
// arrival, open the stage with HTTP Headers Reference first.
const queryField = (page: Page) => page.getByRole('textbox', { name: 'Input text', exact: true });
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

test('http-headers-reference landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/http-headers-reference\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['search-headers', 'worked-examples', 'how-matching-works', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.hh-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('HTTP Headers Reference');
  await expect(steps).toContainText('Header');
  await expect(steps).toContainText('Purpose');
  await expect(steps).toContainText('16 header(s)');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry probe-verified queries, meta lines and rows.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  for (const snippet of ['cache', 'Cache-Control', 'Directives such as no-cache, max-age=3600.', '1 header(s)', 'content', '3 header(s)', 'Content-Language', 'Content-Length', 'Content-Type', 'etag', 'ETag', 'If-None-Match', 'Send only if the ETag differs.', '2 header(s)', 'Content-Type Media', 'location', '0 header(s)']) {
    await expect(examples).toContainText(snippet);
  }
  const exampleRows = await page.locator('.hh-example tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
  // The location card renders a single colspan note row instead of
  // data rows, so the data rows before it must match the fixture exactly.
  const dataRows = exampleRows.filter((row) => row.length === 2);
  expect(dataRows).toEqual(
    [
      cases.get('cache word finds Cache-Control')!.expected.rows.slice(1),
      cases.get('content widens to three Content rows')!.expected.rows.slice(1),
      cases.get('etag finds ETag and If-None-Match description')!.expected.rows.slice(1),
      cases.get('cross-boundary Content-Type Media matches')!.expected.rows.slice(1),
    ].flat(),
  );

  // Normalisation and substring rules are stated in the guide.
  const matching = page.locator('section[aria-labelledby="how-matching-works"]');
  await expect(matching).toContainText('Content-Type Media type of the body, e.g. application/json; charset=utf-8.');
  await expect(matching).toContainText('surrounding spaces are not');
  await expect(matching).toContainText('Blank lists all 16');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('16 coded entries');
  await expect(limits).toContainText('location');
  await expect(limits).toContainText('Set-Cookie');
  await expect(limits).toContainText('WWW-Authenticate');
  await expect(limits).toContainText('Access-Control-Allow-Origin');
  await expect(limits).toContainText('Accept-Encoding');
  await expect(limits).toContainText('returns three rows');
  await expect(limits).toContainText('If-Modified-Since');

  // Technical detail stays in a closed disclosure with the full 16-row table.
  const details = page.locator('.hh-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('input.toLowerCase()');
  expect(detailsText).toContain('${n} ${d}');
  expect(detailsText).toContain('16 entries');
  const detailsRows = await details.locator('tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
  const emptyCase = cases.get('empty query returns full table')!;
  expect(detailsRows).toEqual(emptyCase.expected.rows.slice(1));

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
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
