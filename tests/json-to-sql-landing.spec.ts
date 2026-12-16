import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// json-to-sql is a workbench tool (suite 'data', liveRun): its run button is
// [data-wb-run] labelled "Generate SQL", the input is the "JSON array of
// objects" textarea, and the only other field is the secondary "Target table
// name" text input (initial 'records'), hidden on the landing stage until the
// first Generate SQL click opens the workspace. The processor
// (src/tools/suite/data-suite.ts json-to-sql branch) parses the JSON with no
// try/catch, sanitises the table name to [A-Za-z0-9_], takes the union of
// object keys as the bare column list, and emits one INSERT per element with
// strings single-quoted (single quotes doubled), finite numbers bare,
// booleans as TRUE/FALSE, and null/missing/empty-string as NULL; nested
// objects/arrays fall through String(v) ('[object Object]' / comma-joined).
// It returns text, a `Generated N SQL INSERT statement(s) for "<table>".`
// meta line and a `<table>.sql` download, so the workbench offers Copy output
// plus a Download link. Every expected string below comes from
// tests/fixtures/examples/json-to-sql/cases.json, written by replicating
// that branch verbatim in .scratch/json-to-sql-probe/probe.mjs. Invalid-JSON
// cases carry errorKind 'json-parse': the branch adds no wording of its own,
// so the refusal test recomputes the parser message in-page (nodeError in
// the fixture is the Node record of the same message).
const ROUTE = '/data-tools/json-to-sql/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/json-to-sql/cases.json', import.meta.url));

interface SqlCase {
  name: string;
  live: boolean;
  tableName: string;
  input: string;
  expected?: string;
  meta?: string;
  filename?: string;
  error?: string;
  errorKind?: string;
  nodeError?: string;
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function loadCases(): Promise<SqlCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: SqlCase[] };
  return book.cases;
}

function byName(cases: SqlCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const inputField = (page: Page) => page.getByLabel('JSON array of objects', { exact: true });
const tableField = (page: Page) => page.getByLabel('Target table name', { exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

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
// slip in doubled quotes, an embedded newline, or the exact join characters.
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

test('json-to-sql landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/data-tools/json-to-sql/');
});

test('json-to-sql staging: table name field appears after the first run and defaults to records', async ({ page }) => {
  const worked = byName(await loadCases()).get('worked example users apostrophe booleans float and null')!;

  await page.goto(ROUTE);
  await expect(tableField(page)).toBeHidden();
  await inputField(page).fill(worked.input);
  await runButton(page).click();
  await expect(tableField(page)).toBeVisible();
  await expect(tableField(page)).toHaveValue('records');

  await tableField(page).fill(worked.tableName);
  await runButton(page).click();
  await expectExactOutput(page, worked);
});

test('json-to-sql replay: every probe case produces the exact emitted SQL, meta and download name', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live && !entry.error && !entry.errorKind);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await generate(page, entry);
    await expectExactOutput(page, entry);
  }
  expect(uploads).toEqual([]);
});

test('json-to-sql quote escape: O\'Brien doubles the quote while quotes, backslash, newline and unicode pass through', async ({ page }) => {
  test.setTimeout(120_000);
  const escaping = byName(await loadCases()).get('single quote doubled other characters untouched unicode kept')!;

  await page.goto(ROUTE);
  await generate(page, escaping);
  await expectExactOutput(page, escaping);
});

test('json-to-sql refusals: non-array input shows the tool message and invalid JSON shows the raw parser message', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName(await loadCases());

  const refused = [
    cases.get('empty array is refused')!,
    cases.get('single object top level is refused')!,
    cases.get('number top level is refused')!,
  ];
  for (const entry of refused) {
    await page.goto(ROUTE);
    await generate(page, entry);
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(entry.error!);
    await expect(page.locator('[data-wb-meta]')).toBeHidden();
    await expect(inputField(page)).toHaveValue(entry.input);
  }

  const parseFailures = [
    cases.get('invalid JSON surfaces the raw parser message with no prefix')!,
    cases.get('empty input surfaces the raw parser message with no prefix')!,
  ];
  for (const entry of parseFailures) {
    await page.goto(ROUTE);
    await generate(page, entry);
    // The processor adds no wording of its own: the alert is exactly the
    // message this browser's JSON.parse raises for the same text, recomputed
    // in-page rather than hard-coding one engine version's phrasing.
    const expectedMessage = await page.evaluate((src: string) => {
      try {
        JSON.parse(src);
        return null;
      } catch (err) {
        return (err as Error).message;
      }
    }, entry.input);
    expect(expectedMessage, entry.name).toBeTruthy();
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(expectedMessage!);
    await expect(page.locator('[data-wb-meta]')).toBeHidden();
    await expect(inputField(page)).toHaveValue(entry.input);
  }
});

test('json-to-sql landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for json-to-sql stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/json-to-sql/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.jts-guide')).toHaveCount(0);
});
