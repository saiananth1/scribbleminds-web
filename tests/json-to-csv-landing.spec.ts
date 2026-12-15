import { expectPublicGuide } from './public-guide';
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

test('json-to-csv landing presents the guide without sample downloads and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const worked = cases.get('worked example later row extra key joins the header')!;
  const nested = cases.get('nested object and array cells become compact JSON text')!;

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/json-to-csv\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('JSON to CSV');

  for (const id of ['convert-steps', 'headers-and-cells', 'quoting-and-endings', 'formula-cells', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide section itself carries no trust phrases and no sample downloads.
  // (Scoped to .j2c-guide: the tool's own generated data.csv download lives
  // in the workbench actions, not in this guide.)
  const guideText = (await page.locator('.j2c-guide').textContent())!.toLowerCase();
  for (const banned of [
    'runs in your browser',
    'no sign-up required',
    'no sign up required',
    'original stays intact',
    'no uploads required',
    'zero uploads',
    'never leaves your browser',
    'not uploaded',
  ]) {
    expect(guideText).not.toContain(banned);
  }
  await expect(page.locator('.j2c-guide a[href^="/examples/"], .j2c-guide [href$=".csv"], .j2c-guide [download]')).toHaveCount(0);
  // Detail stays in closed <details>.
  await expect(page.locator('.j2c-technical:not([open])')).toHaveCount(2);

  // Worked examples carry the probe-verified input/output strings exactly.
  // The emitted CSV is LF-joined only: assert no CR appears anywhere in it.
  expect(worked.expected).not.toContain('\r');
  expect(worked.expected!.endsWith('\n')).toBe(false);
  const inputs = await page.locator('.j2c-input').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(inputs).toEqual([worked.input, nested.input]);
  const outputs = await page.locator('.j2c-output').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(outputs).toEqual([worked.expected, nested.expected]);

  // Steps quote the real controls and targets, verbatim from the registry.
  const steps = page.locator('.j2c-steps');
  await expect(steps).toContainText('JSON array');
  await expect(steps).toContainText('Import .json file (optional)');
  await expect(steps).toContainText('Convert to CSV');
  await expect(steps).toContainText('Download data.csv');
  await expect(steps).toContainText('Exported 3 CSV row(s).');

  const headers = page.locator('section[aria-labelledby="headers-and-cells"]');
  await expect(headers).toContainText('union of object keys');
  await expect(headers).toContainText('first-seen order');
  await expect(headers).toContainText('a,c,b');
  await expect(headers).toContainText('same number of cells');
  await expect(headers).toContainText('[object Object]');
  await expect(page.locator('.j2c-guide')).not.toContainText(BANNED_PHRASES);

  const quoting = page.locator('section[aria-labelledby="quoting-and-endings"]');
  await expect(quoting).toContainText('contains a comma, a double quote or a line feed');
  await expect(quoting).toContainText('single line feed');
  await expect(quoting).toContainText('no trailing line feed');
  await expect(quoting).toContainText('never uses carriage-return/line-feed pairs');

  const formula = page.locator('section[aria-labelledby="formula-cells"]');
  await expect(formula).toContainText('adds no prefix');
  await expect(formula).toContainText('=1+1');
  await expect(formula).toContainText('-5');

  // Failures quote the processor-branch refusals and the workbench-client
  // messages verbatim.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Invalid JSON:');
  await expect(failures).toContainText('Provide a non-empty JSON array of objects or arrays.');
  await expect(failures).toContainText('Could not read this file. Choose another file or paste the text.');
  await expect(failures).toContainText('Clipboard access is blocked. Select the output text and copy manually.');

  // Closed detail carries the quoting traps and the preview limits.
  const details = page.locator('.j2c-technical');
  const trapsText = (await details.nth(0).evaluate((el) => el.textContent ?? '')).toLowerCase();
  expect(trapsText).toContain('lone carriage return');
  expect(trapsText).toContain('[object object]');
  const limitsText = (await details.nth(1).evaluate((el) => el.textContent ?? '')).toLowerCase();
  expect(limitsText).toContain('first 100 output rows');
  expect(limitsText).toContain('600 lines');
  expect(limitsText).toContain('120,000 characters');
  expect(limitsText).toContain('counts the header row');

  // Visible FAQs and structured data align 1:1 when FAQs exist.
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  if (visibleQuestions.length > 0) {
    const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
    expect(faqNode).toBeTruthy();
    expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
    expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);
  } else {
    expect(faqNode).toBeUndefined();
  }

  expect(uploads).toEqual([]);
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
