import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-suite.ts, mime-lookup branch) filters a
// fixed 16-row table: q = input.trim().toLowerCase(), then keeps rows where
// `${ext} ${mime}`.toLowerCase().includes(q) (all rows when q is empty), and
// returns meta `${count} MIME type(s)` plus rows headed Extension / MIME
// Type. There is no throw in the branch: blank returns all 16 rows and an
// unknown query returns the header row only, both with no error. Every
// expected meta/rows pair below comes from
// tests/fixtures/examples/mime-lookup/cases.json, written by replicating
// that branch in .scratch/mime-lookup-probe/probe.mjs (16 coded entries
// probed). Quirks the replay pins down: ".js" also matches ".json"
// (substring), "." matches all 16, ".png image/png" matches across the
// ext/space/mime join, and whole filenames such as "photo.png" match 0 rows.
const ROUTE = '/developer-tools/mime-lookup/';
const ACTION = 'Lookup MIME';
const TITLE = 'File Extension & MIME Type Lookup';
const casesFile = fileURLToPath(new URL('./fixtures/examples/mime-lookup/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface MimeCase {
  name: string;
  input: { query: string };
  expected: { meta: string; rows: string[][] };
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<MimeCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: MimeCase[] };
  return book.cases;
}

function byName(cases: MimeCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. The single
// Extension or MIME keyword field is the primary field; if it is not
// visible on arrival, open the stage with Lookup MIME first.
const queryField = (page: Page) => page.getByRole('textbox', { name: 'Extension or MIME keyword', exact: true });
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

async function expectExactResult(page: Page, entry: MimeCase) {
  await expect
    .poll(async () => page.locator('[data-wb-meta]').textContent(), { timeout: 20_000 })
    .toBe(entry.expected.meta);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(entry.expected.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('mime-lookup landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/mime-lookup\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['look-up-a-type', 'worked-examples', 'how-matching-works', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.ml-steps');
  await expect(steps).toContainText('Extension or MIME keyword');
  await expect(steps).toContainText('Lookup MIME');
  await expect(steps).toContainText('Extension');
  await expect(steps).toContainText('MIME Type');
  await expect(steps).toContainText('16 MIME type(s)');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry probe-verified queries, meta lines and rows.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  for (const snippet of ['.svg', 'image/svg+xml', '1 MIME type(s)', '.jpg / .jpeg', 'image/jpeg', 'image/', '5 MIME type(s)', 'photo.png', '0 MIME type(s)']) {
    await expect(examples).toContainText(snippet);
  }
  const exampleRows = await page.locator('.ml-example tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
  // The photo.png card renders a single colspan note row instead of data
  // rows, so the data rows before it must match the fixture exactly.
  const dataRows = exampleRows.filter((row) => row.length === 2);
  expect(dataRows).toEqual(
    [
      cases.get('dotted extension .svg')!.expected.rows.slice(1),
      cases.get('uppercase SVG normalised')!.expected.rows.slice(1),
      cases.get('jpg grouped row')!.expected.rows.slice(1),
      cases.get('image/ prefix returns five rows in coded order')!.expected.rows.slice(1),
    ].flat(),
  );

  // Normalisation and substring rules are stated in the guide.
  const matching = page.locator('section[aria-labelledby="how-matching-works"]');
  await expect(matching).toContainText('video/mp4');
  await expect(matching).toContainText('.png image/png');
  await expect(matching).toContainText('Grouped rows are single rows');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('16 coded entries');
  await expect(limits).toContainText('.txt');
  await expect(limits).toContainText('.xml');
  await expect(limits).toContainText('.gif');
  await expect(limits).toContainText('returns two rows');

  // Technical detail stays in a closed disclosure with the full 16-row table.
  const details = page.locator('.ml-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('input.trim().toLowerCase()');
  expect(detailsText).toContain('${ext} ${mime}');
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

test('mime-lookup replay: extensions, MIME fragments, casing, padding and substring edges produce exact rows', async ({ page }) => {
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

test('mime-lookup defines no error for blank or unknown text: blank lists all 16, unknown lists none', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  for (const name of ['empty query returns full table', 'unknown query returns header only', 'dotted filename photo.png finds nothing']) {
    const entry = cases.get(name)!;
    await lookup(page, entry.input.query);
    await expectExactResult(page, entry);
    await expect(page.locator('[data-wb-error]')).toBeHidden();
  }
});

test('mime-lookup landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for mime-lookup stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/mime-lookup/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ml-section')).toHaveCount(0);
});
