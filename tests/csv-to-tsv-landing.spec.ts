import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// csv-to-tsv is a workbench tool (suite 'data', liveRun): its run button is
// [data-wb-run] labelled "Convert to TSV", the input is the "CSV input"
// textarea, and the only other field is the "Or import CSV file" (.csv/.txt)
// import. There is no output-delimiter field: the processor
// (src/tools/suite/data-suite.ts csv-to-tsv branch) auto-detects the source
// delimiter from the first line, parses, and always re-serialises with a tab
// delimiter and minimal tab-oriented quoting; it returns text plus a
// `Converted N row(s).` meta line and no downloads, so the workbench offers
// Copy output. Empty, whitespace-only and all-empty inputs are completed
// conversions to empty text with `Converted 0 row(s).`, not errors. Every
// expected string below comes from
// tests/fixtures/examples/csv-to-tsv/cases.json, written by replicating that
// branch verbatim in .scratch/csv-to-tsv-probe/probe.mjs. The two live:false
// cases (pasted BOM, lone CR inside a quoted field) are documented there and
// are not replayed through the textarea.
const ROUTE = '/data-tools/csv-to-tsv/';
const ACTION = 'Convert to TSV';
const casesFile = fileURLToPath(new URL('./fixtures/examples/csv-to-tsv/cases.json', import.meta.url));
const teamCsv = fileURLToPath(new URL('./fixtures/examples/csv-to-tsv/team.csv', import.meta.url));

interface ConvCase {
  name: string;
  live: boolean;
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

const inputField = (page: Page) => page.getByLabel('CSV input', { exact: true });
const convertButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

// No secondary field to set: fill the textarea, then run explicitly (the
// explicit click also clears any debounced live run from the fill). The
// first click on the landing stage opens the workspace and runs.
async function convert(page: Page, entry: ConvCase) {
  await inputField(page).fill(entry.input);
  await convertButton(page).click();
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

test('csv-to-tsv landing presents the guide without sample downloads and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const workedComma = cases.get('comma to tab drops quotes around comma-bearing fields')!;
  const workedSemi = cases.get('semicolon source is detected and written as tab')!;
  const workedTab = cases.get('tab and newline inside fields stay quoted, comma field goes bare')!;

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/csv-to-tsv\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('CSV to TSV Converter');

  for (const id of ['convert-steps', 'source-reading', 'tab-writing', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide section itself carries no trust phrases and no sample downloads.
  // (Scoped to .ctv-guide: the workspace chrome outside this section is not
  // part of this landing copy.)
  const guideText = (await page.locator('.ctv-guide').textContent())!.toLowerCase();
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
  await expect(page.locator('.ctv-guide a[href^="/examples/"], .ctv-guide [href$=".csv"], .ctv-guide [href$=".tsv"], .ctv-guide [download]')).toHaveCount(0);
  // Detail stays in closed <details>.
  await expect(page.locator('.ctv-technical:not([open])')).toHaveCount(2);

  // Published fixture really is the probe input for the comma-to-tab worked
  // example: 85 bytes, trailing newline included.
  const publishedCsv = await readFile(teamCsv);
  expect(publishedCsv.length).toBe(85);
  expect(publishedCsv.toString('utf-8')).toBe(workedComma.input);

  // Worked examples carry the probe-verified input/output strings exactly
  // (the comma-to-tab input snippet omits its trailing newline).
  const inputs = await page.locator('.ctv-input').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(inputs).toEqual([
    workedComma.input.replace(/\n$/, ''),
    workedSemi.input,
    workedTab.input,
  ]);
  const outputs = await page.locator('.ctv-output').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(outputs).toEqual([
    workedComma.expected,
    workedSemi.expected,
    workedTab.expected,
  ]);

  // Steps quote the real controls and the fixed tab output, verbatim from
  // the registry: there is no output-delimiter choice to describe.
  const steps = page.locator('.ctv-steps');
  await expect(steps).toContainText('CSV input');
  await expect(steps).toContainText('Or import CSV file');
  await expect(steps).toContainText('Convert to TSV');
  await expect(steps).toContainText('Copy output');
  await expect(steps).toContainText('Converted 3 row(s).');
  await expect(steps).toContainText('always a tab');
  await expect(page.locator('input[data-wb-import]')).toHaveAttribute('accept', '.csv,.txt');

  const reading = page.locator('section[aria-labelledby="source-reading"]');
  await expect(reading).toContainText('first line');
  await expect(reading).toContainText('cannot be chosen');
  await expect(reading).toContainText('00123');
  await expect(reading).toContainText('Ragged rows');

  const writing = page.locator('section[aria-labelledby="tab-writing"]');
  await expect(writing).toContainText('Always a real tab character');
  await expect(writing).toContainText('contains a tab');
  await expect(writing).toContainText('written bare');
  await expect(writing).toContainText('No backslash escaping is used');
  await expect(writing).toContainText('no trailing line feed');
  await expect(page.locator('.ctv-guide')).not.toContainText(BANNED_PHRASES);

  // Closed detail carries the preview limits verbatim.
  const details = page.locator('.ctv-technical');
  await expect(details).toHaveCount(2);
  expect(await details.nth(0).evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.nth(1).evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const writerDetailsText = (await details.nth(1).evaluate((el) => el.textContent ?? '')).toLowerCase();
  expect(writerDetailsText).toContain('600 lines');
  expect(writerDetailsText).toContain('120,000 characters');
  expect(writerDetailsText).toContain('first 100 parsed rows');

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

test('csv-to-tsv replay: every live source produces the exact tab-separated text', async ({ page }) => {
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

test('csv-to-tsv empty inputs convert to empty text with no error', async ({ page }) => {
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

test('csv-to-tsv file import loads the fixture text and converts it', async ({ page }) => {
  const worked = byName(await loadCases()).get('comma to tab drops quotes around comma-bearing fields')!;

  await page.goto(ROUTE);
  const picker = page.waitForEvent('filechooser');
  await page.locator('label[for="wb-csv-to-tsv-importFile"]').click();
  await (await picker).setFiles(teamCsv);
  await expect(inputField(page)).toHaveValue(worked.input);
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(worked.expected);
  await expect(page.locator('[data-wb-meta]')).toHaveText(worked.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('csv-to-tsv landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for csv-to-tsv stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/csv-to-tsv/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ctv-guide')).toHaveCount(0);
});
