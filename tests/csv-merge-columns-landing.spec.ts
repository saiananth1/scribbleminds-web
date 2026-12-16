import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// csv-merge-columns is a workbench tool (registry.ts makeJellyTool, suite
// 'data' -> data-suite.ts delegates to data-extras.ts csv-merge-columns
// branch). Fields: textarea input (label 'Input text'), text columns
// (label 'Columns (comma-separated)', initial ''), text separator (label
// 'Separator', initial ' '), text mergedName (label 'Merged column name',
// initial 'combined'), checkbox keepOriginal (label 'Keep original
// columns', initial true). There is no file/import field on this tool, and
// the secondary fields are hidden until the run button opens the workspace.
// liveRun defaults to true for jelly tools, so edits re-run silently; the
// tests still click the run button before asserting.
//
// Fixtures are probe-generated (.scratch/csv-merge-columns-probe/probe.mjs
// replicating detectDelimiter/parseCsv/toCsv and the csv-merge-columns
// branch of src/tools/suite/data-extras.ts verbatim). input.csv is 125
// bytes: a header, three name rows (empty middle, empty first), a ',,' line
// and a trailing blank line — the parser drops the last two. merged.csv is
// the exact 113-byte processor output (no trailing LF) for columns
// 'first,middle,last', separator ' ', mergedName 'full_name'.
const inputCsv = fileURLToPath(new URL('./fixtures/examples/csv-merge-columns/input.csv', import.meta.url));
const mergedCsv = fileURLToPath(new URL('./fixtures/examples/csv-merge-columns/merged.csv', import.meta.url));
const ROUTE = '/data-tools/csv-merge-columns/';
const INPUT_BYTES = 125;
const OUTPUT_BYTES = 113;
const EMPTY_ERROR = 'Enter CSV text (or import a .csv file) first.';

const WORKED_INPUT = [
  'first,middle,last,city',
  'Ada,King,Lovelace,London',
  'Grace,,Hopper,Arlington',
  'Alan,,Turing,Bletchley',
  ',Katherine,Johnson,Hampton',
  ',,',
  '',
].join('\n');
const WORKED_OUTPUT = [
  'city,full_name',
  'London,Ada King Lovelace',
  'Arlington,Grace  Hopper',
  'Bletchley,Alan  Turing',
  'Hampton, Katherine Johnson',
].join('\n');
const META_WORKED = 'Merged 3 column(s) with separator “ ”.';

// First click on the landing stage opens the workspace (running the empty
// starting input); only then are the merge controls visible.
async function openStage(page: Page) {
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('textarea[name="input"]')).toBeVisible();
  await expect(page.locator('input[name="columns"]')).toBeVisible();
}

async function runMerge(page: Page) {
  await page.locator('[data-wb-run]').click();
}

// toContainText/toHaveText normalise whitespace, which would hide the
// double-space, leading-space and trailing-space truths — compare raw
// textContent of the output <pre> (cleaner-test pattern).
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

interface MergeFields {
  columns: string;
  separator: string;
  mergedName: string;
}

async function runCase(page: Page, input: string, fields: MergeFields, expectedText: string, expectedMeta: string) {
  await page.locator('textarea[name="input"]').fill(input);
  await page.getByLabel('Columns (comma-separated)', { exact: true }).fill(fields.columns);
  await page.getByLabel('Separator', { exact: true }).fill(fields.separator);
  await page.getByLabel('Merged column name', { exact: true }).fill(fields.mergedName);
  await runMerge(page);
  await expectExactOutput(page, expectedText);
  await expectMeta(page, expectedMeta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('csv-merge-columns landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/data-tools/csv-merge-columns/');
});

test('csv-merge-columns worked example and probe cases replay through the real controls with exact output and meta', async ({ page }) => {
  test.setTimeout(180_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);
  await openStage(page);

  // Worked example through the real controls: exact merged text (double
  // space for the empty middle cell, leading space for the empty first
  // cell), exact meta, Copy output offered, and no download link at all.
  await runCase(
    page,
    WORKED_INPUT,
    { columns: 'first,middle,last', separator: ' ', mergedName: 'full_name' },
    WORKED_OUTPUT,
    META_WORKED,
  );
  await expect(page.getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Keep original columns is a no-op in this build: unchecking it leaves
  // text and meta byte-identical (picked columns removed either way).
  await page.locator('input[name="keepOriginal"]').uncheck();
  await runMerge(page);
  await expectExactOutput(page, WORKED_OUTPUT);
  await expectMeta(page, META_WORKED);
  await page.locator('input[name="keepOriginal"]').check();
  await runMerge(page);
  await expectExactOutput(page, WORKED_OUTPUT);
  await expectMeta(page, META_WORKED);

  // Blank Columns field picks the first two header columns.
  await runCase(
    page,
    'name,city,score\nAlice,New York,98\nBob,Tokyo,85',
    { columns: '', separator: ' ', mergedName: 'combined' },
    'score,combined\n98,Alice New York\n85,Bob Tokyo',
    'Merged 2 column(s) with separator “ ”.',
  );

  // Order typed in the field is ignored; header order decides the join.
  await runCase(
    page,
    'first,city,last\nAda,London,Lovelace',
    { columns: 'last,first', separator: '-', mergedName: 'x' },
    'city,x\nLondon,Ada-Lovelace',
    'Merged 2 column(s) with separator “-”.',
  );

  // Three columns, a quoted comma inside a picked cell, and a multi-char
  // separator: the merged cell is quoted on output; the empty street cell
  // still contributes its separators.
  await runCase(
    page,
    'id,street,city,zip\n1,"57 Maiden Lane, Apt 4",New York,10001\n2,,Austin,73301',
    { columns: 'street,city,zip', separator: ' | ', mergedName: 'address' },
    'id,address\n1,"57 Maiden Lane, Apt 4 | New York | 10001"\n2, | Austin | 73301',
    'Merged 3 column(s) with separator “ | ”.',
  );

  // Cleared separator joins with nothing between the cells.
  await runCase(
    page,
    'first,last\nAda,Lovelace',
    { columns: 'first,last', separator: '', mergedName: 'combined' },
    'combined\nAdaLovelace',
    'Merged 2 column(s) with separator “”.',
  );

  // A comma separator puts a comma in the merged cell, so it is quoted.
  await runCase(
    page,
    'first,last\nAda,Lovelace',
    { columns: 'first,last', separator: ',', mergedName: 'combined' },
    'combined\n"Ada,Lovelace"',
    'Merged 2 column(s) with separator “,”.',
  );

  // Unknown names and case mismatches are silently not picked.
  await runCase(
    page,
    'first,city\nAda,London',
    { columns: 'First,missing,first', separator: ' ', mergedName: 'combined' },
    'city,combined\nLondon,Ada',
    'Merged 1 column(s) with separator “ ”.',
  );

  // No name matches: Merged 0, all columns kept, merged cells empty.
  await runCase(
    page,
    'first,city\nAda,London',
    { columns: 'nope', separator: '-', mergedName: 'combined' },
    'first,city,combined\nAda,London,',
    'Merged 0 column(s) with separator “-”.',
  );

  // A spaces-only Columns field is not the blank-field default: it also
  // picks nothing (Merged 0) instead of the first two columns.
  await runCase(
    page,
    'first,city,score\nAda,London,98',
    { columns: '   ', separator: ' ', mergedName: 'combined' },
    'first,city,score,combined\nAda,London,98,',
    'Merged 0 column(s) with separator “ ”.',
  );

  // Empty picked cells are never skipped: trailing separator after Alan,
  // and the separator alone when both picked cells are empty.
  await runCase(
    page,
    'first,last,city\nAlan,,Paris\n,,London',
    { columns: 'first,last', separator: ' ', mergedName: 'combined' },
    'city,combined\nParis,Alan \nLondon, ',
    'Merged 2 column(s) with separator “ ”.',
  );

  // Semicolon input (most frequent in the first line) merges to comma output.
  await runCase(
    page,
    'first;last;city\nAda;Lovelace;London',
    { columns: 'first,last', separator: ' ', mergedName: 'combined' },
    'city,combined\nLondon,Ada Lovelace',
    'Merged 2 column(s) with separator “ ”.',
  );

  // Ragged rows: a missing picked cell reads as empty; cells past the last
  // header are dropped.
  await runCase(
    page,
    'a,b,c\nx,y\np,q,r,EXTRA,more',
    { columns: 'b,c', separator: '-', mergedName: 'combined' },
    'a,combined\nx,y-\np,q-r',
    'Merged 2 column(s) with separator “-”.',
  );

  // Header names are trimmed for matching; data cells are not trimmed.
  await runCase(
    page,
    ' first , last , city \n Ada , Lovelace ,London',
    { columns: 'first,last', separator: ' ', mergedName: 'combined' },
    'city,combined\nLondon, Ada   Lovelace ',
    'Merged 2 column(s) with separator “ ”.',
  );

  // Cleared Merged column name falls back to 'combined'; a name with
  // surrounding spaces is used as typed; a comma in the name is quoted.
  await runCase(
    page,
    'first,last\nAda,Lovelace',
    { columns: 'first,last', separator: ' ', mergedName: '' },
    'combined\nAda Lovelace',
    'Merged 2 column(s) with separator “ ”.',
  );
  await runCase(
    page,
    'first,last\nAda,Lovelace',
    { columns: 'first,last', separator: ' ', mergedName: ' full ' },
    ' full \nAda Lovelace',
    'Merged 2 column(s) with separator “ ”.',
  );
  await runCase(
    page,
    'first,last\nAda,Lovelace',
    { columns: 'first,last', separator: ' ', mergedName: 'full,name' },
    '"full,name"\nAda Lovelace',
    'Merged 2 column(s) with separator “ ”.',
  );

  // Header-only input is not refused: output is the single header line.
  await runCase(
    page,
    'first,last\n',
    { columns: 'first,last', separator: ' ', mergedName: 'combined' },
    'combined',
    'Merged 2 column(s) with separator “ ”.',
  );

  // Two empty headers both become 'column1' and are both picked by it.
  await runCase(
    page,
    ',,city\nx,y,Paris',
    { columns: 'column1', separator: '-', mergedName: 'combined' },
    'city,combined\nParis,x-y',
    'Merged 2 column(s) with separator “-”.',
  );

  // Duplicate header names: every column with the name is picked.
  await runCase(
    page,
    'a,a,b\nx,y,z',
    { columns: 'a', separator: '-', mergedName: 'combined' },
    'b,combined\nz,x-y',
    'Merged 2 column(s) with separator “-”.',
  );

  // A line break inside a quoted picked cell stays in the merged cell,
  // which is then quoted and spans lines in the output text.
  await runCase(
    page,
    'a,note,city\n1,"line1\nline2",Paris',
    { columns: 'a,note', separator: ' ', mergedName: 'combined' },
    'city,combined\nParis,"1 line1\nline2"',
    'Merged 2 column(s) with separator “ ”.',
  );

  expect(uploads).toEqual([]);
});

test('csv-merge-columns refuses empty, whitespace-only and commas-only input with the processor message', async ({ page }) => {
  test.setTimeout(120_000);

  for (const input of ['', '  \n  \n', ',,\n,,\n']) {
    await page.goto(ROUTE);
    await openStage(page);
    await page.locator('textarea[name="input"]').fill(input);
    await runMerge(page);
    await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-wb-error]')).toHaveText(EMPTY_ERROR);
    await expect(page.locator('[data-wb-output] pre')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
  }
});

test('csv-merge-columns landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for csv-merge-columns stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/csv-merge-columns/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mcg-guide')).toHaveCount(0);
});
