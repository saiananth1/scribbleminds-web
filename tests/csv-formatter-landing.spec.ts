import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Published example: probe-generated (.scratch/csv-formatter-probe/probe.mjs
// replicating src/tools/suite/data-extras.ts detectDelimiter/parseCsv/toCsv
// and the csv-formatter branch verbatim — data-suite.ts delegates to
// data-extras first, so that branch is the authority here). messy.csv is
// 157 bytes: a spaced header, two Alice rows whose inner spaces survive
// trimming (ends only), a blank line, a ',,' line, a quoted-comma row, and a
// short Bob row. The parser drops the blank and ',,' lines (5 rows kept,
// duplicates kept, no padding); formatted.csv is 134 bytes, no trailing LF.
const messyCsv = fileURLToPath(new URL('./fixtures/examples/csv-formatter/messy.csv', import.meta.url));
const formattedCsv = fileURLToPath(new URL('./fixtures/examples/csv-formatter/formatted.csv', import.meta.url));
const ROUTE = '/data-tools/csv-formatter/';
const INPUT_BYTES = 157;
const OUTPUT_BYTES = 134;

const WORKED_INPUT = [
  ' name , city , note ',
  '  Alice   Smith , New   York , ready ',
  'Alice   Smith,New York,ready',
  '',
  ',,',
  ' "Reyes, Amelia" , Lisbon , "Said ""ready"" on Friday" ',
  'Bob,Porto',
].join('\n');
const WORKED_OUTPUT = [
  'name,city,note',
  'Alice   Smith,New   York,ready',
  'Alice   Smith,New York,ready',
  '"Reyes, Amelia",Lisbon,"Said ""ready"" on Friday"',
  'Bob,Porto',
].join('\n');
const WORKED_SEMI = [
  'name;city;note',
  'Alice   Smith;New   York;ready',
  'Alice   Smith;New York;ready',
  'Reyes, Amelia;Lisbon;"Said ""ready"" on Friday"',
  'Bob;Porto',
].join('\n');
const META_COMMA_5 = 'Reformatted 5 row(s) with “,” delimiter, trimmed cells, LF endings.';
const META_SEMI_5 = 'Reformatted 5 row(s) with “;” delimiter, trimmed cells, LF endings.';
const META_COMMA_2 = 'Reformatted 2 row(s) with “,” delimiter, trimmed cells, LF endings.';
const REFUSAL = 'Enter CSV text (or import a .csv file) first.';

// toContainText/toHaveText normalise whitespace, which would hide the
// inner-space and no-trailing-newline truths — compare raw textContent.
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

async function fillAndFormat(page: Page, input: string) {
  await page.getByLabel('Input text', { exact: true }).fill(input);
  await page.getByRole('button', { name: 'CSV Formatter', exact: true }).click();
}

async function selectDelimiter(page: Page, value: string) {
  await page.getByLabel('Delimiter', { exact: true }).selectOption(value);
}

test('csv-formatter landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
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
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/csv-formatter\/$/);
  await expect(page.getByRole('heading', { name: 'CSV Formatter', level: 1 })).toBeVisible();

  for (const id of ['format-steps', 'how-formatting-works', 'input-and-output', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide section itself carries no trust phrases and no sample downloads.
  const guideText = (await page.locator('.cfmt-guide').textContent())!.toLowerCase();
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
  await expect(page.locator('.cfmt-guide a[href^="/examples/"], .cfmt-guide a[href$=".csv"]')).toHaveCount(0);
  // Detail stays in closed <details>.
  const details = page.locator('.cfmt-technical');
  await expect(details).toHaveCount(2);
  expect(await details.nth(0).evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.nth(1).evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('.cfmt-technical:not([open])')).toHaveCount(2);

  // Published fixtures really are the probe input and output, byte for byte;
  // the output has no trailing newline.
  const publishedInput = await readFile(messyCsv);
  expect(publishedInput.length).toBe(INPUT_BYTES);
  expect(publishedInput.toString('utf-8')).toBe(WORKED_INPUT);
  const publishedOutput = await readFile(formattedCsv);
  expect(publishedOutput.length).toBe(OUTPUT_BYTES);
  expect(publishedOutput.toString('utf-8')).toBe(WORKED_OUTPUT);
  expect(WORKED_OUTPUT.endsWith('\n')).toBe(false);

  // The worked example shows both texts; the input pre keeps its spacing
  // per line (compared trimmed line-by-line, trailing spaces aside).
  const pres = page.locator('.cfmt-example pre');
  await expect(pres).toHaveCount(2);
  const inputLines = ((await pres.nth(0).textContent()) ?? '').split('\n').map((line) => line.trim());
  expect(inputLines).toEqual(WORKED_INPUT.split('\n').map((line) => line.trim()));
  expect(await pres.nth(1).textContent()).toBe(WORKED_OUTPUT);
  await expect(page.locator('.cfmt-example')).toContainText(META_COMMA_5);

  // Steps quote the real controls; there is no file field at all, and the
  // output Delimiter select defaults to comma.
  const steps = page.locator('.cfmt-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('CSV Formatter');
  await expect(steps).toContainText('Delimiter');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  expect(await page.locator('select[name="delimiter"]').evaluate((el) => (el as HTMLSelectElement).value)).toBe(',');

  // Rule rows carry the verified truths from the data-extras branch.
  const how = page.locator('section[aria-labelledby="how-formatting-works"]');
  await expect(how).toContainText('first physical line');
  await expect(how).toContainText('does not pick the input delimiter');
  await expect(how).toContainText('output delimiter');
  await expect(how).toContainText('is not padded');
  await expect(how).toContainText('no header detection');
  await expect(how).toContainText('Duplicate rows and row order are kept');

  const io = page.locator('section[aria-labelledby="input-and-output"]');
  await expect(io).toContainText('no trailing line feed');
  await expect(io).toContainText('no download link');
  await expect(io).toContainText('Copy output');
  await expect(io).toContainText('TAB when tab is chosen');

  // Closed detail carries the preview limits and the commas-only outcome.
  const detailsText = (await details.nth(1).evaluate((el) => el.textContent ?? '')).toLowerCase();
  expect(detailsText).toContain('600 lines');
  expect(detailsText).toContain('120,000 characters');
  expect(detailsText).toContain('full formatted text');
  expect(detailsText).toContain('commas-only lines');

  // Failures quote the processor message (data-extras.ts) verbatim, and note
  // that this tool has no import control despite the wording.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText(REFUSAL);
  await expect(failures).toContainText('no import control');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'CSV Formatter', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('csv-formatter worked example replays through the real controls: exact preview text, delimiter conversions, and rule cases', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  // Worked example through the textarea: exact formatted text in the
  // preview, exact meta, Copy output offered, and no download link at all
  // (the branch returns text + meta only).
  await page.goto(ROUTE);
  await fillAndFormat(page, WORKED_INPUT);
  await expectExactOutput(page, WORKED_OUTPUT);
  await expectMeta(page, META_COMMA_5);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  // Output delimiter conversion: semicolon output rewrites every row and
  // re-judges quoting against ';' (the comma cell loses its quotes).
  await selectDelimiter(page, ';');
  await expectExactOutput(page, WORKED_SEMI);
  await expectMeta(page, META_SEMI_5);
  await selectDelimiter(page, ',');
  await expectExactOutput(page, WORKED_OUTPUT);
  await expectMeta(page, META_COMMA_5);

  // Semicolon and tab inputs are auto-detected from the first line and
  // written back comma-separated under the default output delimiter.
  await fillAndFormat(page, 'name;city\nAna;Porto');
  await expectExactOutput(page, 'name,city\nAna,Porto');
  await expectMeta(page, META_COMMA_2);
  await fillAndFormat(page, 'name\tcity\nAna\tPorto');
  await expectExactOutput(page, 'name,city\nAna,Porto');
  await expectMeta(page, META_COMMA_2);

  // Pipe and tab outputs: quoting is judged against the output delimiter,
  // and the tab meta line names TAB.
  await fillAndFormat(page, 'a,b\n"x|y",z');
  await selectDelimiter(page, '|');
  await expectExactOutput(page, 'a|b\n"x|y"|z');
  await expectMeta(page, 'Reformatted 2 row(s) with “|” delimiter, trimmed cells, LF endings.');
  await fillAndFormat(page, 'a,b\n"x\ty",z');
  await selectDelimiter(page, '\\t');
  await expectExactOutput(page, 'a\tb\n"x\ty"\tz');
  await expectMeta(page, 'Reformatted 2 row(s) with “TAB” delimiter, trimmed cells, LF endings.');
  await selectDelimiter(page, ',');
  await expectExactOutput(page, 'a,b\nx\ty,z');

  // A blank first line falls back to comma, so the semicolons stay as text
  // in one-cell rows.
  await fillAndFormat(page, '\nname;city\nAna;Porto');
  await expectExactOutput(page, 'name;city\nAna;Porto');
  await expectMeta(page, META_COMMA_2);

  // Trimming touches the ends only: inner space runs survive, duplicates
  // are kept, and values stay as written text.
  await fillAndFormat(page, '  a   b ,007,1.0\n  a   b ,007,1.0');
  await expectExactOutput(page, 'a   b,007,1.0\na   b,007,1.0');
  await expectMeta(page, META_COMMA_2);

  // A line break inside a quoted field is preserved and re-quoted, not
  // collapsed to a space.
  await fillAndFormat(page, 'name,note\n"line1\nline2",z');
  await expectExactOutput(page, 'name,note\n"line1\nline2",z');
  await expectMeta(page, META_COMMA_2);

  // Quirks from the closed detail: raw first-line delimiter counting picks
  // semicolon for '"a;b;c",x', and a stray quote swallows the next line.
  await fillAndFormat(page, '"a;b;c",x\n1,2');
  await expectExactOutput(page, '"a;b;c,x"\n"1,2"');
  await expectMeta(page, META_COMMA_2);
  await fillAndFormat(page, 'a"b,c\nd,e');
  await expectExactOutput(page, '"ab,c\nd,e"');
  await expectMeta(page, 'Reformatted 1 row(s) with “,” delimiter, trimmed cells, LF endings.');

  // No header exemption or renaming: an empty first header cell stays empty.
  await fillAndFormat(page, ',city\n,Porto');
  await expectExactOutput(page, ',city\n,Porto');
  await expectMeta(page, META_COMMA_2);

  // Unicode passes through untouched (there is no padding-width maths to
  // skew), and a CRLF/CR pasted input comes back LF-joined. The textarea
  // normalises pasted line breaks itself, so this asserts the LF output.
  await fillAndFormat(page, 'café,東京\n\u00A0Ana\u00A0,Porto');
  await expectExactOutput(page, 'café,東京\nAna,Porto');
  await expectMeta(page, META_COMMA_2);
  await fillAndFormat(page, 'a,b\r\nx,y\rz,w\n');
  await expectExactOutput(page, 'a,b\nx,y\nz,w');
  await expectMeta(page, 'Reformatted 3 row(s) with “,” delimiter, trimmed cells, LF endings.');

  expect(uploads).toEqual([]);
});

test('csv-formatter refuses empty, whitespace-only and commas-only input with the one processor message', async ({ page }) => {
  test.setTimeout(120_000);

  // Each zero-row outcome throws the same message (data-extras.ts) and
  // leaves no output actions behind. Commas-only input is refused here —
  // the parser drops every all-empty row, leaving zero rows.
  for (const input of ['', '  \n  \n', ',,\n,,\n']) {
    await page.goto(ROUTE);
    await fillAndFormat(page, input);
    await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-wb-error]')).toHaveText(REFUSAL);
    await expect(page.locator('[data-wb-actions] button, [data-wb-actions] a')).toHaveCount(0);
  }
});

test('csv-formatter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for csv-formatter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/csv-formatter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cfmt-guide')).toHaveCount(0);
});
