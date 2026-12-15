import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// csv-delimiter-converter is a workbench tool (suite 'data', liveRun): its run
// button is [data-wb-run] labelled "Switch Delimiter", the input is the
// "Delimited input" textarea, and the only other field is the secondary
// "Output delimiter" select, hidden on the landing stage until the first
// Switch Delimiter click opens the workspace. The processor
// (src/tools/suite/data-suite.ts csv-delimiter-converter branch) auto-detects
// the source delimiter from the first line, parses, and re-serialises with
// minimal quoting for the target delimiter; it returns text plus a
// `Converted N row(s).` meta line and no downloads, so the workbench offers
// Copy output. Every expected string below comes from
// tests/fixtures/examples/csv-delimiter-converter/cases.json, written by
// replicating that branch verbatim in
// .scratch/csv-delimiter-converter-probe/probe.mjs. The two live:false cases
// (pasted BOM, lone CR inside a quoted field) are documented there and are
// not replayed through the textarea.
const ROUTE = '/data-tools/csv-delimiter-converter/';
const ACTION = 'Switch Delimiter';
const casesFile = fileURLToPath(new URL('./fixtures/examples/csv-delimiter-converter/cases.json', import.meta.url));
const teamCsv = fileURLToPath(new URL('./fixtures/examples/csv-delimiter-converter/team.csv', import.meta.url));

interface ConvCase {
  name: string;
  live: boolean;
  toDelimiter: string;
  detected: string;
  input: string;
  expected: string;
  meta: string;
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function loadCases(): Promise<ConvCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: ConvCase[] };
  return book.cases;
}

function byName(cases: ConvCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const inputField = (page: Page) => page.getByLabel('Delimited input', { exact: true });
const delimiterSelect = (page: Page) => page.getByLabel('Output delimiter', { exact: true });
const switchButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

// The Output delimiter select is secondary: hidden until the first
// Switch Delimiter click opens the workspace stage. Fill first, open the
// stage if needed, set the target, then run explicitly (the explicit click
// also clears any debounced live run from the fill).
async function convert(page: Page, entry: ConvCase) {
  await inputField(page).fill(entry.input);
  if (!(await delimiterSelect(page).isVisible())) {
    await switchButton(page).click();
    await expect(delimiterSelect(page)).toBeVisible();
  }
  await delimiterSelect(page).selectOption(entry.toDelimiter);
  await switchButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in tab separators, spaces kept verbatim, or a missing trailing newline.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, entry: ConvCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('csv-delimiter-converter landing presents the guide without sample downloads and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const workedSemi = cases.get('comma to semicolon with quoted commas')!;
  const workedComma = cases.get('semicolon to comma')!;
  const workedTab = cases.get('comma to tab quotes only the tab-bearing field')!;

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/csv-delimiter-converter\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('CSV Delimiter Converter');

  for (const id of ['convert-steps', 'source-reading', 'output-writing', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide section itself carries no trust phrases and no sample downloads.
  // (Scoped to .dc-guide: the workspace chrome outside this section is not
  // part of this landing copy.)
  const guideText = (await page.locator('.dc-guide').textContent())!.toLowerCase();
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
  await expect(page.locator('.dc-guide a[href^="/examples/"], .dc-guide [href$=".csv"], .dc-guide [href$=".tsv"], .dc-guide [download]')).toHaveCount(0);
  // Detail stays in closed <details>.
  await expect(page.locator('.dc-technical:not([open])')).toHaveCount(2);

  // Published fixture really is the probe input for the comma-to-semicolon
  // worked example: 82 bytes, trailing newline included.
  const publishedCsv = await readFile(teamCsv);
  expect(publishedCsv.length).toBe(82);
  expect(publishedCsv.toString('utf-8')).toBe(workedSemi.input);

  // Worked examples carry the probe-verified input/output strings exactly
  // (the comma-to-semicolon input snippet omits its trailing newline).
  const inputs = await page.locator('.dc-input').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(inputs).toEqual([
    workedSemi.input.replace(/\n$/, ''),
    workedComma.input,
    workedTab.input,
  ]);
  const outputs = await page.locator('.dc-output').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(outputs).toEqual([
    workedSemi.expected,
    workedComma.expected,
    workedTab.expected,
  ]);

  // Steps quote the real controls and targets, verbatim from the registry.
  const steps = page.locator('.dc-steps');
  await expect(steps).toContainText('Delimited input');
  await expect(steps).toContainText('Or import table');
  await expect(steps).toContainText('Output delimiter');
  await expect(steps).toContainText('Semicolon (;)');
  await expect(steps).toContainText('Pipe (|)');
  await expect(steps).toContainText('Comma (,)');
  await expect(steps).toContainText('Tab (\\t)');
  await expect(steps).toContainText('Switch Delimiter');
  await expect(steps).toContainText('Copy output');
  await expect(steps).toContainText('Converted 3 row(s).');

  const reading = page.locator('section[aria-labelledby="source-reading"]');
  await expect(reading).toContainText('first line');
  await expect(reading).toContainText('cannot be chosen');
  await expect(reading).toContainText('00123');
  await expect(reading).toContainText('Ragged rows');

  const writing = page.locator('section[aria-labelledby="output-writing"]');
  await expect(writing).toContainText('no trailing line feed');
  await expect(writing).toContainText('600 lines');
  await expect(writing).toContainText('120,000 characters');
  await expect(writing).toContainText('first 100 parsed rows');
  await expect(page.locator('.dc-guide')).not.toContainText(BANNED_PHRASES);

  const requirements = page.locator('section[aria-labelledby="file-requirements"]');
  await expect(requirements).toContainText('no row, column or size cap');

  // Failures quote the workbench-client messages verbatim and the empty
  // conversion status from the processor branch.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Converted 0 row(s).');
  await expect(failures).toContainText('Could not read this file. Choose another file or paste the text.');
  await expect(failures).toContainText('Clipboard access is blocked. Select the output text and copy manually.');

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

test('csv-delimiter-converter replay: every direction produces the exact converted text', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await convert(page, entry);
    await expectExactOutput(page, entry);
  }

  // Text result: Copy output is offered, no download link anywhere.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('csv-delimiter-converter empty inputs convert to empty text with no error', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  for (const name of [
    'empty input converts to empty text',
    'whitespace-only input converts to empty text',
    'all-empty delimiter rows convert to empty text',
  ]) {
    const entry = cases.get(name)!;
    await convert(page, entry);
    await expectExactOutput(page, entry);
    // Even the empty result is copyable text; still no download offered.
    await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
    await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  }
});

test('csv-delimiter-converter file import loads the fixture text and converts it', async ({ page }) => {
  const worked = byName(await loadCases()).get('comma to semicolon with quoted commas')!;

  await page.goto(ROUTE);
  const picker = page.waitForEvent('filechooser');
  await page.locator('label[for="wb-csv-delimiter-converter-importFile"]').click();
  await (await picker).setFiles(teamCsv);
  await expect(inputField(page)).toHaveValue(worked.input);
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(worked.expected);
  await expect(page.locator('[data-wb-meta]')).toHaveText(worked.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('csv-delimiter-converter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for csv-delimiter-converter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/csv-delimiter-converter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dc-guide')).toHaveCount(0);
});
