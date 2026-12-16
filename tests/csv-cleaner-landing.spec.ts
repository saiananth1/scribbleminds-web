import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Published example: probe-generated (.scratch/csv-cleaner-probe/probe.mjs
// replicating src/tools/suite/data-suite.ts detectDelimiter/parseCsv/toCsv
// and the csv-cleaner branch verbatim). messy.csv is 153 bytes: a spaced
// header, an Alice row whose inner spaces collapse, its clean duplicate, a
// lowercase alice row, a blank line, a ',,' line, and a quoted-comma row.
// The parser drops the blank and ',,' lines (5 parsed rows); dedupe drops
// the second Alice row, leaving cleaned.csv (108 bytes, no trailing LF).
const messyCsv = fileURLToPath(new URL('./fixtures/examples/csv-cleaner/messy.csv', import.meta.url));
const cleanedCsv = fileURLToPath(new URL('./fixtures/examples/csv-cleaner/cleaned.csv', import.meta.url));
const ROUTE = '/data-tools/csv-cleaner/';
const INPUT_BYTES = 153;
const OUTPUT_BYTES = 108;

const WORKED_INPUT = [
  ' name , city , note ',
  ' Alice   Smith , New   York , ',
  'Alice Smith,New York,',
  'alice smith,New York,',
  '',
  ',,',
  '"Reyes, Amelia" , Lisbon , "Said ""ready"" on Friday"',
].join('\n');
const WORKED_OUTPUT = [
  'name,city,note',
  'Alice Smith,New York,',
  'alice smith,New York,',
  '"Reyes, Amelia",Lisbon,"Said ""ready"" on Friday"',
].join('\n');
const WORKED_OFF = [
  'name,city,note',
  'Alice Smith,New York,',
  'Alice Smith,New York,',
  'alice smith,New York,',
  '"Reyes, Amelia",Lisbon,"Said ""ready"" on Friday"',
].join('\n');
const META_ON = 'Kept 4 clean row(s) (removed 1 duplicate(s)).';
const META_OFF = 'Kept 5 clean row(s) (removed 0 duplicate(s)).';

// toContainText/toHaveText normalise whitespace, which would hide the
// collapsed-space and no-trailing-newline truths — compare raw textContent.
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

async function fillAndClean(page: Page, input: string) {
  await page.getByLabel('CSV input', { exact: true }).fill(input);
  await page.getByRole('button', { name: 'Clean CSV', exact: true }).click();
}

async function downloadCleaned(page: Page) {
  const link = page.getByRole('link', { name: 'Download cleaned.csv', exact: true });
  await expect(link).toBeVisible({ timeout: 20_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('cleaned.csv');
  return readFile((await download.path())!);
}

test('csv-cleaner landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/data-tools/csv-cleaner/');
});

test('csv-cleaner worked example replays through the real controls: exact download, meta, dedupe toggle, import, and rule cases', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  // Worked example through the textarea: exact cleaned text, exact meta,
  // and a cleaned.csv download byte-identical to the probe fixture.
  await page.goto(ROUTE);
  await fillAndClean(page, WORKED_INPUT);
  await expectExactOutput(page, WORKED_OUTPUT);
  await expectMeta(page, META_ON);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  const downloaded = await downloadCleaned(page);
  expect(downloaded.toString('utf-8')).toBe(WORKED_OUTPUT);
  expect(downloaded.equals(await readFile(cleanedCsv))).toBe(true);

  // Toggle off: both Alice rows stay (spaces still cleaned) and the counts
  // line keeps its wording with removed 0. Toggle back on: duplicate goes.
  await page.locator('input[name="dedupe"]').uncheck();
  await expectExactOutput(page, WORKED_OFF);
  await expectMeta(page, META_OFF);
  await page.locator('input[name="dedupe"]').check();
  await expectExactOutput(page, WORKED_OUTPUT);
  await expectMeta(page, META_ON);

  // Case variants are not duplicates: matching is case-sensitive.
  await fillAndClean(page, 'Alice,Paris\nalice,Paris\nALICE,Paris');
  await expectExactOutput(page, 'Alice,Paris\nalice,Paris\nALICE,Paris');
  await expectMeta(page, 'Kept 3 clean row(s) (removed 0 duplicate(s)).');

  // Whitespace variants collapse first, then match as duplicates.
  await fillAndClean(page, 'Alice  Smith ,Paris\nAlice Smith,Paris\n  Alice Smith,Paris  ');
  await expectExactOutput(page, 'Alice Smith,Paris');
  await expectMeta(page, 'Kept 1 clean row(s) (removed 2 duplicate(s)).');

  // No header exemption: a repeated header line is a duplicate row.
  await fillAndClean(page, 'name,city\nname,city\nAna,Porto\nname,city');
  await expectExactOutput(page, 'name,city\nAna,Porto');
  await expectMeta(page, 'Kept 2 clean row(s) (removed 2 duplicate(s)).');

  // Quoted commas and escaped quotes survive; a quoted line break collapses
  // to a space instead of splitting the row.
  await fillAndClean(page, '"a,b","x""y"\n"line1\nline2",z');
  await expectExactOutput(page, '"a,b","x""y"\nline1 line2,z');
  await expectMeta(page, 'Kept 2 clean row(s) (removed 0 duplicate(s)).');

  // Semicolon input (most frequent in the first line) cleans to comma output.
  await fillAndClean(page, 'name;city\nAna;Porto\nAna;Porto');
  await expectExactOutput(page, 'name,city\nAna,Porto');
  await expectMeta(page, 'Kept 2 clean row(s) (removed 1 duplicate(s)).');

  // A blank first line falls back to comma, so the semicolons stay as text.
  await fillAndClean(page, '\nname;city\nAna;Porto');
  await expectExactOutput(page, 'name;city\nAna;Porto');
  await expectMeta(page, 'Kept 2 clean row(s) (removed 0 duplicate(s)).');

  // Ragged rows keep their own cell counts; only the exact repeat is dropped.
  await fillAndClean(page, 'a,b,c\nx,y\nx,y,z,w\nx,y');
  await expectExactOutput(page, 'a,b,c\nx,y\nx,y,z,w');
  await expectMeta(page, 'Kept 3 clean row(s) (removed 1 duplicate(s)).');

  // Values stay as written text: leading zeros and decimals are not parsed.
  await fillAndClean(page, '007,1.0,03/04/2024\n 007 , 1.0 , 03/04/2024 ');
  await expectExactOutput(page, '007,1.0,03/04/2024');
  await expectMeta(page, 'Kept 1 clean row(s) (removed 1 duplicate(s)).');

  // The same fixture through the file import control fills CSV input and
  // runs to the identical cleaned text and counts.
  await page.goto(ROUTE);
  await page.locator('input[data-wb-import]').setInputFiles({
    name: 'messy.csv',
    mimeType: 'text/csv',
    buffer: await readFile(messyCsv),
  });
  await expectExactOutput(page, WORKED_OUTPUT);
  await expectMeta(page, META_ON);
  await expect(page.getByLabel('CSV input', { exact: true })).toHaveValue(WORKED_INPUT);

  expect(uploads).toEqual([]);
});

test('csv-cleaner refuses empty and whitespace-only input but not commas-only input', async ({ page }) => {
  test.setTimeout(120_000);

  // Empty input: the processor's single refusal, shown as-is, no download.
  await page.goto(ROUTE);
  await fillAndClean(page, '');
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText('Paste CSV/TSV data to clean.');
  await expect(page.getByRole('link', { name: /Download cleaned\.csv/ })).toHaveCount(0);

  // Whitespace-only input: same refusal.
  await page.goto(ROUTE);
  await fillAndClean(page, '  \n  \n');
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText('Paste CSV/TSV data to clean.');
  await expect(page.getByRole('link', { name: /Download cleaned\.csv/ })).toHaveCount(0);

  // Commas-only lines are not refused: they parse to zero rows, so the
  // output is empty, the counts line says Kept 0, and cleaned.csv is empty.
  await page.goto(ROUTE);
  await fillAndClean(page, ',,\n,,\n');
  await expectMeta(page, 'Kept 0 clean row(s) (removed 0 duplicate(s)).');
  await expectExactOutput(page, '');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  const emptyDownload = await downloadCleaned(page);
  expect(emptyDownload.length).toBe(0);
});

test('csv-cleaner landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for csv-cleaner stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/csv-cleaner/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cln-guide')).toHaveCount(0);
});
