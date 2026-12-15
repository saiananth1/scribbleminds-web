import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Published example: probe-generated (.scratch/csv-split-column-probe/probe.mjs
// replicating src/tools/suite/data-extras.ts detectDelimiter/parseCsv/toCsv,
// the shared header setup, and the csv-split-column branch verbatim).
// people.csv is 63 bytes; people-split.csv is 77 bytes with no trailing LF.
// The branch has NO delimiter field: for each cell it takes chunks of
// non-whitespace of width ceil(cell.length / parts), keeps only the first
// `parts` chunks, and pads missing pieces with ''. It returns text plus
// rows slice(0, 50) and no downloads, so the workbench offers Copy output.
const peopleCsv = fileURLToPath(new URL('./fixtures/examples/csv-split-column/people.csv', import.meta.url));
const peopleSplitCsv = fileURLToPath(new URL('./fixtures/examples/csv-split-column/people-split.csv', import.meta.url));
const ROUTE = '/data-tools/csv-split-column/';
const ERROR_TEXT = 'Enter CSV text (or import a .csv file) first.';

const WORKED_INPUT = 'full_name,city,score\nAlice Smith,New York,98\nBob Jones,Tokyo,85';
const WORKED_OUTPUT = 'full_name_1,full_name_2,city,score\nAlice,Smith,New York,98\nBob,Jones,Tokyo,85';
const WORKED_META = 'Split “full_name” into 2 column(s).';

const inputField = (page: Page) => page.getByLabel('Input text', { exact: true });
const columnField = (page: Page) => page.getByLabel('Column name', { exact: true });
const partsField = (page: Page) => page.getByLabel('Parts', { exact: true });
const runButton = (page: Page) => page.getByRole('button', { name: 'CSV Split Column', exact: true });

// toContainText/toHaveText normalise whitespace, which would hide preserved
// spaces in untouched cells and the no-trailing-newline truth — compare raw.
async function expectExactOutput(page: Page, expected: string) {
  await expect
    .poll(
      () => page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? ''),
      { timeout: 20_000 },
    )
    .toBe(expected);
}

async function expectMeta(page: Page, expected: string) {
  await expect(page.locator('[data-wb-meta]')).toHaveText(expected, { timeout: 20_000 });
}

// Column name and Parts are secondary fields hidden on the landing stage
// until the first CSV Split Column click opens the workspace. Fill the
// input, open the stage if needed, set both fields, then run explicitly
// (clearing any debounced live run from the fills).
async function split(page: Page, input: string, column: string, parts: string) {
  await inputField(page).fill(input);
  if (!(await columnField(page).isVisible())) {
    await runButton(page).click();
    await expect(columnField(page)).toBeVisible();
  }
  await columnField(page).fill(column);
  await partsField(page).fill(parts);
  await runButton(page).click();
}

async function expectSplit(page: Page, expected: string, meta: string) {
  await expectExactOutput(page, expected);
  await expectMeta(page, meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('csv-split-column landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/csv-split-column\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('CSV Split Column');

  for (const id of ['split-steps', 'how-splitting-works', 'input-and-output', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide section itself carries no trust phrases and no sample downloads.
  const guideText = (await page.locator('.spc-guide').textContent())!.toLowerCase();
  for (const banned of [
    'runs in your browser',
    'no sign-up required',
    'no sign up required',
    'original stays intact',
    'no uploads required',
    'zero uploads',
    'never leaves your browser',
    'not uploaded',
    '100% local',
  ]) {
    expect(guideText).not.toContain(banned);
  }
  await expect(page.locator('.spc-guide a[href^="/examples/"], .spc-guide [href$=".csv"]')).toHaveCount(0);
  // Detail stays in closed <details>.
  const details = page.locator('.spc-technical');
  await expect(details).toHaveCount(2);
  expect(await details.nth(0).evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.nth(1).evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('.spc-technical:not([open])')).toHaveCount(2);

  // Published fixtures really are the probe input and output, byte for byte;
  // the output has no trailing newline.
  const publishedInput = await readFile(peopleCsv);
  expect(publishedInput.length).toBe(63);
  expect(publishedInput.toString('utf-8')).toBe(WORKED_INPUT);
  const publishedOutput = await readFile(peopleSplitCsv);
  expect(publishedOutput.length).toBe(77);
  expect(publishedOutput.toString('utf-8')).toBe(WORKED_OUTPUT);
  expect(WORKED_OUTPUT.endsWith('\n')).toBe(false);

  // The worked example shows both texts exactly as probed.
  const pres = page.locator('.spc-example pre');
  await expect(pres).toHaveCount(2);
  expect(await pres.nth(0).textContent()).toBe(WORKED_INPUT);
  expect(await pres.nth(1).textContent()).toBe(WORKED_OUTPUT);
  await expect(page.locator('.spc-example')).toContainText(WORKED_META);

  // Steps quote the real controls: Input text, Column name (blank default),
  // Parts (2 by default), the CSV Split Column action, and Copy output.
  // There is no import control for this tool.
  const steps = page.locator('.spc-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('Column name');
  await expect(steps).toContainText('Parts');
  await expect(steps).toContainText('CSV Split Column');
  await expect(steps).toContainText('Copy output');
  expect(await page.locator('input[name="column"]').evaluate((el) => (el as HTMLInputElement).value)).toBe('');
  expect(await page.locator('input[name="parts"]').evaluate((el) => (el as HTMLInputElement).value)).toBe('2');
  await expect(page.locator('input[data-wb-import]')).toHaveCount(0);

  // Rule rows carry the verified truths from the processor branch:
  // no delimiter field, exact column matching with first-column fallback,
  // dropped extra chunks, mid-word chopping, and punctuation kept attached.
  const how = page.locator('section[aria-labelledby="how-splitting-works"]');
  await expect(how).toContainText('no delimiter field');
  await expect(how).toContainText('match a trimmed header name exactly');
  await expect(how).toContainText('splits the first column');
  await expect(how).toContainText('clamped to between 2 and 6');
  await expect(how).toContainText('Mado');
  await expect(how).toContainText('Only the first Parts chunks are kept');
  await expect(how).toContainText('dropped, not merged');
  await expect(how).toContainText('red|blu');
  await expect(how).toContainText('full_name_1');
  await expect(how).toContainText('always comma-separated');

  const io = page.locator('section[aria-labelledby="input-and-output"]');
  await expect(io).toContainText('no trailing line feed');
  await expect(io).toContainText('No download file is offered');
  await expect(io).toContainText('Copy output');

  // Closed detail carries the cutting quirks and the preview limits.
  const cutText = (await details.nth(0).evaluate((el) => el.textContent ?? '')).toLowerCase();
  expect(cutText).toContain('only spaces');
  expect(cutText).toContain('column1');
  expect(cutText).toContain('tab');
  const limitsText = (await details.nth(1).evaluate((el) => el.textContent ?? '')).toLowerCase();
  expect(limitsText).toContain('first 50 output rows');
  expect(limitsText).toContain('600 lines');
  expect(limitsText).toContain('120,000 characters');
  expect(limitsText).toContain('name_1,name_2,city');

  // Failures quote the processor message (data-suite via data-extras) verbatim.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText(ERROR_TEXT);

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

test('csv-split-column replay: exact split output and meta across column, parts, and ragged cases', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  // Worked example through the real controls: exact text, exact meta, and
  // Copy output offered with no download link (processor returns no files).
  await page.goto(ROUTE);
  await split(page, WORKED_INPUT, 'full_name', '2');
  await expectSplit(page, WORKED_OUTPUT, WORKED_META);
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  // Blank Column name splits the first column.
  await split(page, 'name,city\nAlice Smith,Paris', '', '2');
  await expectSplit(page, 'name_1,name_2,city\nAlice,Smith,Paris', 'Split “name” into 2 column(s).');

  // An unmatched name (and a case mismatch) silently falls back to the
  // first column; the meta line names the column actually split.
  await split(page, 'name,city\nAlice Smith,Paris', 'missing', '2');
  await expectSplit(page, 'name_1,name_2,city\nAlice,Smith,Paris', 'Split “name” into 2 column(s).');
  await split(page, 'name,city\nAlice Smith,Paris', 'City', '2');
  await expectSplit(page, 'name_1,name_2,city\nAlice,Smith,Paris', 'Split “name” into 2 column(s).');

  // Spaces inside the split cell are skipped between chunks.
  await split(page, 'name,city\n  Alice   Smith  ,Paris', 'name', '2');
  await expectSplit(page, 'name_1,name_2,city\nAlice,Smith,Paris', 'Split “name” into 2 column(s).');

  // More chunks than Parts: extra chunks are dropped, not merged.
  await split(page, 'place,score\nNew York City,9', 'place', '2');
  await expectSplit(page, 'place_1,place_2,score\nNew,York,9', 'Split “place” into 2 column(s).');

  // A single word is chopped mid-word at ceil(length / parts).
  await split(page, 'name,score\nMadonna,9\nABCDEFGHIJ,8', 'name', '2');
  await expectSplit(page, 'name_1,name_2,score\nMado,nna,9\nABCDE,FGHIJ,8', 'Split “name” into 2 column(s).');
  await split(page, 'code,x\nABCDEFGHIJ,1', 'code', '3');
  await expectSplit(page, 'code_1,code_2,code_3,x\nABCD,EFGH,IJ,1', 'Split “code” into 3 column(s).');

  // Fewer chunks than Parts are padded with empty cells, as is an empty cell.
  await split(page, 'name,city\nAl Bo,Paris', 'name', '3');
  await expectSplit(page, 'name_1,name_2,name_3,city\nAl,Bo,,Paris', 'Split “name” into 3 column(s).');
  await split(page, 'name,city,score\n,Paris,9\nAlice Smith,Paris,8', 'name', '2');
  await expectSplit(page, 'name_1,name_2,city,score\n,,Paris,9\nAlice,Smith,Paris,8', 'Split “name” into 2 column(s).');

  // Whitespace-only split cell: the spaces become the first piece.
  await split(page, 'name,city\n ,Paris', 'name', '2');
  await expectSplit(page, 'name_1,name_2,city\n ,,Paris', 'Split “name” into 2 column(s).');

  // Punctuation is not a separator: pipe, hyphen and slash stay attached
  // and chunks can end mid-token. A quoted comma cell splits the same way
  // and the comma-bearing piece is quoted on output.
  await split(page, 'tags,score\nred|blue|green,9', 'tags', '2');
  await expectSplit(page, 'tags_1,tags_2,score\nred|blu,e|green,9', 'Split “tags” into 2 column(s).');
  await split(page, 'ref,score\njean-luc-01,9\na/b/c,8', 'ref', '2');
  await expectSplit(page, 'ref_1,ref_2,score\njean-l,uc-01,9\na/b,/c,8', 'Split “ref” into 2 column(s).');
  await split(page, 'note,city\n"Reyes, Amelia",Lisbon', 'note', '2');
  await expectSplit(page, 'note_1,note_2,city\n"Reyes,",Amelia,Lisbon', 'Split “note” into 2 column(s).');

  // Parts is rounded then clamped to 2–6; empty falls back to 2.
  await split(page, 'name,city\nAlice Smith,Paris', 'name', '1');
  await expectSplit(page, 'name_1,name_2,city\nAlice,Smith,Paris', 'Split “name” into 2 column(s).');
  await split(page, 'name,city\nA1 B2 C3 D4 E5 F6 G7,Paris', 'name', '9');
  await expectSplit(page, 'name_1,name_2,name_3,name_4,name_5,name_6,city\nA1,B2,C3,D4,E5,F6,Paris', 'Split “name” into 6 column(s).');
  await split(page, 'name,city\nAlice Mary Smith,Paris', 'name', '2.6');
  await expectSplit(page, 'name_1,name_2,name_3,city\nAlice,Mary,Smith,Paris', 'Split “name” into 3 column(s).');
  await split(page, 'name,city\nAlice Smith,Paris', 'name', '');
  await expectSplit(page, 'name_1,name_2,city\nAlice,Smith,Paris', 'Split “name” into 2 column(s).');

  // Semicolon source (detected from the first line) still writes comma output.
  await split(page, 'name;city\nAlice Smith;Paris', 'name', '2');
  await expectSplit(page, 'name_1,name_2,city\nAlice,Smith,Paris', 'Split “name” into 2 column(s).');

  // Untouched cells keep their written form, including surrounding spaces.
  await split(page, 'name,city\nAlice Smith,  Paris  ', 'name', '2');
  await expectSplit(page, 'name_1,name_2,city\nAlice,Smith,  Paris  ', 'Split “name” into 2 column(s).');

  // Ragged rows: a row missing the split cell stays short; extra cells kept.
  await split(page, 'a,b,full_name\nx,y\np,q,Alice Smith', 'full_name', '2');
  await expectSplit(page, 'a,b,full_name_1,full_name_2\nx,y\np,q,Alice,Smith', 'Split “full_name” into 2 column(s).');
  await split(page, 'name,city\nAlice Smith,Paris,extra', 'name', '2');
  await expectSplit(page, 'name_1,name_2,city\nAlice,Smith,Paris,extra', 'Split “name” into 2 column(s).');

  // Duplicate header names: the first occurrence is split.
  await split(page, 'name,name,city\nAlice Smith,Bob Jones,Paris', 'name', '2');
  await expectSplit(page, 'name_1,name_2,name,city\nAlice,Smith,Bob Jones,Paris', 'Split “name” into 2 column(s).');

  // Blank parsed rows are dropped before splitting.
  await split(page, 'name,city\n\nAlice Smith,Paris\n,,\nBob Jones,Oslo', 'name', '2');
  await expectSplit(page, 'name_1,name_2,city\nAlice,Smith,Paris\nBob,Jones,Oslo', 'Split “name” into 2 column(s).');

  // Header-only input expands the header and is not refused.
  await split(page, 'name,city\n', 'name', '2');
  await expectSplit(page, 'name_1,name_2,city', 'Split “name” into 2 column(s).');

  expect(uploads).toEqual([]);
});

test('csv-split-column refuses input that parses to zero rows', async ({ page }) => {
  test.setTimeout(120_000);

  for (const input of ['', '  \n  \n', ',,\n,,\n']) {
    await page.goto(ROUTE);
    await inputField(page).fill(input);
    await runButton(page).click();
    await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-wb-error]')).toHaveText(ERROR_TEXT);
    await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toHaveCount(0);
    await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  }
});

test('csv-split-column landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for csv-split-column stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/csv-split-column/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.spc-guide')).toHaveCount(0);
});
