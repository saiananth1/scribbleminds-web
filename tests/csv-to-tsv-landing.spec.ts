import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

test('csv-to-tsv landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/data-tools/csv-to-tsv/');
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
