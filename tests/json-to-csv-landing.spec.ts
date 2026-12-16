import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-to-csv is a workbench tool (suite 'data'): its run button is
// [data-wb-run] labelled "Convert to CSV", its only other field is the
// "JSON array" textarea plus the .json/.txt import. The processor
// (src/tools/suite/data-suite.ts json-to-csv branch, lines 267-299, with the
// shared toCsv at 65-78; there is no papaparse dependency) builds a header
// from the union of object keys in first-seen order, writes nested
// objects/arrays as compact JSON text, quotes a cell only when it contains
// a comma, a double quote or a line feed, joins rows with a single LF
// (never CRLF, no trailing LF), and prefixes nothing — cells beginning
// with =, +, - or @ are emitted bare. It returns the CSV text, the first
// 100 rows (header included) as a table preview, meta
// `Exported N CSV row(s).` and a data.csv download. Every expected string
// below comes from tests/fixtures/examples/json-to-csv/cases.json, written
// by replicating that branch verbatim in
// .scratch/json-to-csv-probe/probe.mjs. The guide itself offers no sample
// download; the data.csv download asserted here is the tool's own
// workbench action, outside the guide section.
const ROUTE = '/data-tools/json-to-csv/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-to-csv/cases.json', import.meta.url));

interface CsvCase {
  name: string;
  live: boolean;
  input: string;
  expected?: string;
  meta?: string;
  filename?: string;
  previewRows?: string[][];
  error?: string;
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function loadCases(): Promise<CsvCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: CsvCase[] };
  return book.cases;
}

function byName(cases: CsvCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const inputField = (page: Page) => page.getByLabel('JSON array', { exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

async function convert(page: Page, entry: CsvCase) {
  await inputField(page).fill(entry.input);
  await runButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in doubled quotes, a bare carriage return, or the LF-only endings.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function previewRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent ?? '')),
  );
}

async function expectExactOutput(page: Page, entry: CsvCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta!, { timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  const download = page.locator('[data-wb-actions]').getByRole('link', { name: `Download ${entry.filename}`, exact: true });
  await expect(download).toBeVisible();
  await expect(download).toHaveAttribute('download', entry.filename!);
  await expect.poll(() => previewRows(page), { timeout: 20_000 }).toEqual(entry.previewRows);
}

// Capture the real downloaded bytes and compare them as a string.
async function expectDownloadBytes(page: Page, entry: CsvCase) {
  const link = page.locator('[data-wb-actions]').getByRole('link', { name: `Download ${entry.filename}`, exact: true });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(entry.filename);
  const path = await download.path();
  expect(path).toBeTruthy();
  const bytes = await readFile(path!);
  expect(bytes.toString('utf8')).toBe(entry.expected);
}

test('json-to-csv landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/data-tools/json-to-csv/');
});

test('json-to-csv replay: every probe case produces the exact CSV, meta, preview and download bytes', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== undefined);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await convert(page, entry);
    await expectExactOutput(page, entry);
    await expectDownloadBytes(page, entry);
  }
  expect(uploads).toEqual([]);
});

test('json-to-csv refusals: empty array, top-level object and scalar show the processor error', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName(await loadCases());

  for (const name of [
    'empty array is refused',
    'top-level object is refused',
    'top-level scalar is refused',
  ]) {
    const entry = cases.get(name)!;
    await page.goto(ROUTE);
    await convert(page, entry);
    await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-wb-error]')).toHaveText(entry.error!);
    await expect(page.locator('[data-wb-meta]')).toBeHidden();
    await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  }
});

test('json-to-csv refusals: unparsable input shows the Invalid JSON processor prefix', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName(await loadCases());

  for (const name of ['empty input fails JSON parsing', 'trailing comma fails JSON parsing']) {
    const entry = cases.get(name)!;
    await page.goto(ROUTE);
    await convert(page, entry);
    const error = page.locator('[data-wb-error]');
    await expect(error).toBeVisible({ timeout: 20_000 });
    // The wording after the colon is the browser parser's own; the
    // processor-owned prefix is asserted exactly.
    const text = (await error.textContent())!;
    expect(text.startsWith('Invalid JSON:')).toBe(true);
    expect(entry.error!.startsWith('Invalid JSON:')).toBe(true);
    await expect(page.locator('[data-wb-meta]')).toBeHidden();
    await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  }
});

test('json-to-csv landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-to-csv stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-to-csv/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.j2c-guide')).toHaveCount(0);
});
