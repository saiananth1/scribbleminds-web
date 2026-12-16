import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page, type Locator } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Published example: probe-generated (.scratch/csv-studio-probe/probe.mjs
// replicating src/tools/suite/data-extras.ts detectDelimiter/parseCsv/toCsv,
// the empty-rows error, and the csv-studio branch verbatim: trim both ends
// of every cell, drop exact repeat trimmed rows keeping the first, comma
// output, meta counts, rows slice(0, 50), download cleaned.csv).
// messy.csv is 119 bytes: a spaced header, a padded Ana row whose inner
// triple space survives trimming, its clean repeat, a lowercase ana row, a
// blank line, a ',,' line, and a quoted-comma row. The parser drops the
// blank and ',,' lines (5 parsed rows, 4 after the first); de-duplication
// drops the second Ana row, leaving cleaned.csv (78 bytes, no trailing LF)
// and the meta line "Studio clean: 4 → 3 data row(s)...".
// UI-only behaviour (text preview cut after 600 lines / 120,000 chars, Copy
// output holding the full text, table built from the returned rows) lives in
// src/tools/workbench-client.ts and is asserted structurally below.
// Probe-only cases not replayed live: pipe delimiter, delimiter ties,
// blank-first-line fallback, raw-first-line delimiter counts in quotes,
// stray/unclosed quotes, CR-only endings, single-column files, and the
// U+0001 join-key collision.
const messyCsv = fileURLToPath(new URL('./fixtures/examples/csv-studio/messy.csv', import.meta.url));
const cleanedCsv = fileURLToPath(new URL('./fixtures/examples/csv-studio/cleaned.csv', import.meta.url));
const ROUTE = '/data-tools/csv-studio/';
const INPUT_BYTES = 119;
const OUTPUT_BYTES = 78;

const WORKED_INPUT = [
  ' name , city , score ',
  '  Ana   Ruiz ,  Lisbon ,  88  ',
  'Ana   Ruiz,Lisbon,88',
  'ana   Ruiz,Lisbon,88',
  '',
  ',,',
  '"Ruiz, Ana",Porto,91',
].join('\n');
const WORKED_OUTPUT = [
  'name,city,score',
  'Ana   Ruiz,Lisbon,88',
  'ana   Ruiz,Lisbon,88',
  '"Ruiz, Ana",Porto,91',
].join('\n');
const WORKED_META = 'Studio clean: 4 → 3 data row(s), trimmed + de-duplicated.';
const WORKED_ROWS = [
  ['name', 'city', 'score'],
  ['Ana   Ruiz', 'Lisbon', '88'],
  ['ana   Ruiz', 'Lisbon', '88'],
  ['Ruiz, Ana', 'Porto', '91'],
];
const ERROR_TEXT = 'Enter CSV text (or import a .csv file) first.';

const BANNED_PHRASES = [
  'runs in your browser',
  'no sign-up required',
  'no sign up required',
  'original stays intact',
  'no uploads required',
  'zero uploads',
  'never leaves your browser',
  'not uploaded',
  '100% local',
];

// This tool is a workbench tool (registry: textarea "Input text" rows 9 +
// optional importToText file accepting .csv/.tsv/.txt, liveRun false), so
// the run control is [data-wb-run] inside the studio form and the textarea
// must be submitted explicitly — editing never recomputes. Importing a file
// fills the textarea and runs immediately (workbench-client
// loadImportedText). All locators are scoped to the studio form so guide
// text naming the same controls cannot collide.
function studio(page: Page): Locator {
  return page.locator('form[data-workbench-tool]');
}

async function runStudio(page: Page, input: string) {
  const wb = studio(page);
  await wb.getByLabel('Input text', { exact: true }).fill(input);
  await wb.locator('[data-wb-run]').click();
}

// toContainText/toHaveText normalise whitespace, which would hide the kept
// inner spaces and the no-trailing-newline truth — compare raw textContent.
async function expectExactOutput(page: Page, expected: string) {
  await expect
    .poll(
      () =>
        studio(page).evaluate(
          (form) => form.querySelector('[data-wb-output] pre')?.textContent ?? '',
        ),
      { timeout: 20_000 },
    )
    .toBe(expected);
}

async function expectMeta(page: Page, expected: string) {
  await expect(studio(page).locator('[data-wb-meta]')).toHaveText(expected, { timeout: 20_000 });
}

async function readTableRows(page: Page): Promise<string[][]> {
  return studio(page).evaluate((form) => {
    const table = form.querySelector<HTMLTableElement>('[data-wb-output] table');
    if (!table) return [];
    return [...table.rows].map((row) => [...row.cells].map((cell) => cell.textContent ?? ''));
  });
}

async function downloadCleaned(page: Page) {
  const link = studio(page).getByRole('link', { name: 'Download cleaned.csv', exact: true });
  await expect(link).toBeVisible({ timeout: 20_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('cleaned.csv');
  return readFile((await download.path())!);
}

test('csv-studio landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/data-tools/csv-studio/');
});

test('csv-studio worked example and rule cases replay through the real controls with exact output, meta and download', async ({ page }) => {
  test.setTimeout(180_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  // Worked example through the textarea: exact cleaned text, exact counts
  // line, exact table preview rows, and a cleaned.csv download
  // byte-identical to the probe fixture. Copy output is offered beside it.
  await page.goto(ROUTE);
  await runStudio(page, WORKED_INPUT);
  await expectExactOutput(page, WORKED_OUTPUT);
  await expectMeta(page, WORKED_META);
  await expect.poll(() => readTableRows(page), { timeout: 20_000 }).toEqual(WORKED_ROWS);
  await expect(studio(page).locator('[data-wb-error]')).toBeHidden();
  await expect(studio(page).getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  const downloaded = await downloadCleaned(page);
  expect(downloaded.toString('utf-8')).toBe(WORKED_OUTPUT);
  expect(downloaded.equals(await readFile(cleanedCsv))).toBe(true);

  const cases: Array<{ input: string; output: string; meta: string }> = [
    // Inner spacing is kept exactly, so spacing variants are not repeats.
    {
      input: 'name,city\nAna   Ruiz,Lisbon\nAna Ruiz,Lisbon\nAna  Ruiz ,Lisbon',
      output: 'name,city\nAna   Ruiz,Lisbon\nAna Ruiz,Lisbon\nAna  Ruiz,Lisbon',
      meta: 'Studio clean: 3 → 3 data row(s), trimmed + de-duplicated.',
    },
    // Surrounding-space variants trim to the same row and de-duplicate.
    {
      input: 'name,city\n  Ana , Lisbon \nAna,Lisbon\nAna ,Lisbon',
      output: 'name,city\nAna,Lisbon',
      meta: 'Studio clean: 3 → 1 data row(s), trimmed + de-duplicated.',
    },
    // Case variants are not repeats: matching is case-sensitive.
    {
      input: 'name,city\nAna,Lisbon\nana,Lisbon\nANA,Lisbon',
      output: 'name,city\nAna,Lisbon\nana,Lisbon\nANA,Lisbon',
      meta: 'Studio clean: 3 → 3 data row(s), trimmed + de-duplicated.',
    },
    // Semicolon input (most frequent in the first line) cleans to comma output.
    {
      input: 'name;city;score\nAna;Porto;10\n Ana ; Porto ; 10 ',
      output: 'name,city,score\nAna,Porto,10',
      meta: 'Studio clean: 2 → 1 data row(s), trimmed + de-duplicated.',
    },
    // Tab input likewise.
    {
      input: 'name\tcity\nAna\tPorto\nAna\tPorto',
      output: 'name,city\nAna,Porto',
      meta: 'Studio clean: 2 → 1 data row(s), trimmed + de-duplicated.',
    },
    // Quoted commas and doubled quotes survive the round trip.
    {
      input: 'name,note\n"Reyes, Amelia","Said ""ready"" on Friday"',
      output: 'name,note\n"Reyes, Amelia","Said ""ready"" on Friday"',
      meta: 'Studio clean: 1 → 1 data row(s), trimmed + de-duplicated.',
    },
    // A quoted line break is interior text: kept, and re-quoted on output.
    {
      input: 'name,note\nAna,"line1\nline2"\nBob,ok',
      output: 'name,note\nAna,"line1\nline2"\nBob,ok',
      meta: 'Studio clean: 2 → 2 data row(s), trimmed + de-duplicated.',
    },
    // Ragged rows keep their cell counts; a trailing empty cell differs.
    {
      input: 'a,b,c\nx,y\nx,y,\nx,y,z,w\nx,y',
      output: 'a,b,c\nx,y\nx,y,\nx,y,z,w',
      meta: 'Studio clean: 4 → 3 data row(s), trimmed + de-duplicated.',
    },
    // No header exemption: a repeated header line is a repeat row.
    {
      input: 'name,city\nAna,Porto\nname,city\nBob,Oslo',
      output: 'name,city\nAna,Porto\nBob,Oslo',
      meta: 'Studio clean: 3 → 2 data row(s), trimmed + de-duplicated.',
    },
    // An empty header cell stays empty on output.
    {
      input: ',city\nAna,Porto',
      output: ',city\nAna,Porto',
      meta: 'Studio clean: 1 → 1 data row(s), trimmed + de-duplicated.',
    },
    // Header-only input still produces trimmed output with 0 → 0 counts.
    {
      input: ' name , score ',
      output: 'name,score',
      meta: 'Studio clean: 0 → 0 data row(s), trimmed + de-duplicated.',
    },
    // No sorting: row order is the input order.
    {
      input: 'name,score\nZoe,9\nAna,100\nBob,20',
      output: 'name,score\nZoe,9\nAna,100\nBob,20',
      meta: 'Studio clean: 3 → 3 data row(s), trimmed + de-duplicated.',
    },
    // Values stay as written text: leading zeros and decimals are not parsed.
    {
      input: 'code,amount\n007,1.0\n 007 , 1.0 ',
      output: 'code,amount\n007,1.0',
      meta: 'Studio clean: 2 → 1 data row(s), trimmed + de-duplicated.',
    },
    // CRLF input becomes LF output.
    {
      input: 'name,score\r\nAna,10\r\nAna,10\r\n',
      output: 'name,score\nAna,10',
      meta: 'Studio clean: 2 → 1 data row(s), trimmed + de-duplicated.',
    },
    // A BOM at the very start is removed when the first cell is trimmed.
    {
      input: '\uFEFFname,score\nAna,10',
      output: 'name,score\nAna,10',
      meta: 'Studio clean: 1 → 1 data row(s), trimmed + de-duplicated.',
    },
    // Leading blank lines are dropped before the first remaining row.
    {
      input: '\n\nname,score\nAna,10\nAna,10',
      output: 'name,score\nAna,10',
      meta: 'Studio clean: 2 → 1 data row(s), trimmed + de-duplicated.',
    },
  ];

  for (const entry of cases) {
    await runStudio(page, entry.input);
    await expectExactOutput(page, entry.output);
    await expectMeta(page, entry.meta);
    await expect(studio(page).locator('[data-wb-error]')).toBeHidden();
  }

  // The same fixture through the file import control fills Input text and
  // runs to the identical cleaned text and counts line with no extra click.
  await page.goto(ROUTE);
  await studio(page).locator('input[data-wb-import]').setInputFiles({
    name: 'messy.csv',
    mimeType: 'text/csv',
    buffer: await readFile(messyCsv),
  });
  await expectExactOutput(page, WORKED_OUTPUT);
  await expectMeta(page, WORKED_META);
  await expect(studio(page).getByLabel('Input text', { exact: true })).toHaveValue(WORKED_INPUT);

  expect(uploads).toEqual([]);
});

test('csv-studio refuses empty, whitespace-only and commas-only input with the verbatim message and no download', async ({ page }) => {
  test.setTimeout(120_000);

  for (const input of ['', '  \n  \n', '\n,,\n,,\n']) {
    // Fresh page per refusal: a failed run leaves any previous output in place.
    await page.goto(ROUTE);
    await runStudio(page, input);
    const wb = studio(page);
    await expect(wb.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
    await expect(wb.locator('[data-wb-error]')).toHaveText(ERROR_TEXT);
    await expect(wb.locator('[data-wb-meta]')).toBeHidden();
    await expect(wb.locator('[data-wb-output] pre')).toHaveCount(0);
    await expect(wb.getByRole('link', { name: /Download cleaned\.csv/ })).toHaveCount(0);
  }
});

test('csv-studio landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for csv-studio stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/csv-studio/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cs-guide')).toHaveCount(0);
});
