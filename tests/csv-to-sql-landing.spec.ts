import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// csv-to-sql is a workbench tool (suite 'data', liveRun): its run button is
// [data-wb-run] labelled "Generate SQL", the input is the "CSV input"
// textarea, and the only other field is the secondary "Target table name"
// text input (initial 'records'), hidden on the landing stage until the
// first Generate SQL click opens the workspace. The processor
// (src/tools/suite/data-suite.ts csv-to-sql branch) auto-detects the source
// delimiter from the first line, parses, sanitises the table and header
// names to [A-Za-z0-9_], and emits one INSERT per data row with every
// non-empty cell as a single-quoted string (single quotes doubled) and
// empty/missing cells as NULL; it returns text, a
// `Generated N SQL INSERT statement(s) for "<table>".` meta line and a
// `<table>.sql` download, so the workbench offers Copy output plus a
// Download link. Every expected string below comes from
// tests/fixtures/examples/csv-to-sql/cases.json, written by replicating
// that branch verbatim in .scratch/csv-to-sql-probe/probe.mjs. The two
// live:false cases (pasted BOM, lone CR inside a quoted field) are
// documented there and are not replayed through the textarea.
const ROUTE = '/data-tools/csv-to-sql/';
const ACTION = 'Generate SQL';
const casesFile = fileURLToPath(new URL('./fixtures/examples/csv-to-sql/cases.json', import.meta.url));
const usersCsv = fileURLToPath(new URL('./fixtures/examples/csv-to-sql/users.csv', import.meta.url));

interface SqlCase {
  name: string;
  live: boolean;
  tableName: string;
  detected: string;
  input: string;
  expected?: string;
  meta?: string;
  filename?: string;
  error?: string;
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function loadCases(): Promise<SqlCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: SqlCase[] };
  return book.cases;
}

function byName(cases: SqlCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const inputField = (page: Page) => page.getByLabel('CSV input', { exact: true });
const tableField = (page: Page) => page.getByLabel('Target table name', { exact: true });
const runButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

// The Target table name field is secondary: hidden until the first
// Generate SQL click opens the workspace stage. Fill first, open the
// stage if needed, set the table name, then run explicitly (the explicit
// click also clears any debounced live run from the fills).
async function generate(page: Page, entry: SqlCase) {
  await inputField(page).fill(entry.input);
  if (!(await tableField(page).isVisible())) {
    await runButton(page).click();
    await expect(tableField(page)).toBeVisible();
  }
  await tableField(page).fill(entry.tableName);
  await runButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// slip in doubled quotes, spaces kept verbatim, or an embedded newline.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, entry: SqlCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta!);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  const download = page.locator('[data-wb-actions]').getByRole('link', { name: `Download ${entry.filename}`, exact: true });
  await expect(download).toBeVisible();
  await expect(download).toHaveAttribute('download', entry.filename!);
}

test('csv-to-sql landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/data-tools/csv-to-sql/');
});

test('csv-to-sql replay: every probe case produces the exact emitted SQL, meta and download name', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live && !entry.error);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await generate(page, entry);
    await expectExactOutput(page, entry);
  }
  expect(uploads).toEqual([]);
});

test('csv-to-sql refusals: inputs without a header and a data row show the processor error', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName(await loadCases());

  for (const name of [
    'empty input is refused',
    'whitespace-only input is refused',
    'header-only input is refused',
    'header plus only blank rows is refused',
  ]) {
    const entry = cases.get(name)!;
    await page.goto(ROUTE);
    await generate(page, entry);
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(entry.error!);
    await expect(page.locator('[data-wb-meta]')).toBeHidden();
  }
});

test('csv-to-sql file import loads the fixture text, generates with the default table, then honours the table name', async ({ page }) => {
  const worked = byName(await loadCases()).get('worked example users apostrophe empty and leading zero')!;

  await page.goto(ROUTE);
  const picker = page.waitForEvent('filechooser');
  await page.locator('label[for="wb-csv-to-sql-importFile"]').click();
  await (await picker).setFiles(usersCsv);
  await expect(inputField(page)).toHaveValue(worked.input);
  // Import generates immediately with the field's current value ('records').
  const defaultExpected = worked.expected!.replaceAll('INSERT INTO users', 'INSERT INTO records');
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(defaultExpected);
  await expect(page.locator('[data-wb-meta]')).toHaveText('Generated 2 SQL INSERT statement(s) for "records".');
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  await expect(tableField(page)).toBeVisible();
  await tableField(page).fill('users');
  await runButton(page).click();
  await expectExactOutput(page, worked);
});

test('csv-to-sql landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for csv-to-sql stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/csv-to-sql/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cts-guide')).toHaveCount(0);
});
