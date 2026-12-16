import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// mock-data-generator is a workbench tool (registry.ts:3906 makeJellyTool,
// suite 'data', liveRun): Count (number, initial 10) is the primary field
// shown on the landing stage, while Seed (number, initial 42) and Format
// (select, initial 'json', values json/csv/sql/typescript) are secondary
// fields revealed when the first Mock Data Generator click opens the
// workspace. Field labels come from FIELD_LABELS_JELLY (registry.ts:69,72):
// Count, Seed, Format. The processor (src/tools/suite/data-extras.ts,
// lines 130-151, sharing mockRows with the mock-csv sibling) builds the
// rows once from the seed, then prints them per format: JSON (2-space
// array, mock-data.json download, seeded meta), CSV (header + LF rows,
// mock-data.csv download, seeded meta), SQL (one INSERT INTO users per
// row, 'Generated N mock INSERT(s).' meta with no seed, no download) and
// TypeScript (interface User + export const users, typed meta, no
// download); any other format value falls through to JSON. Every expected
// string below comes from
// tests/fixtures/examples/mock-data-generator/cases.json, written by
// replicating that branch verbatim in
// .scratch/mock-data-generator-probe/probe.mjs. The processor-only cases
// (live:false — unknown/missing format, count/seed normalisation, the
// mock-csv sibling) are documented there, not replayed in the browser.
const ROUTE = '/data-tools/mock-data-generator/';
const ACTION = 'Mock Data Generator';
const TITLE = 'Mock Data Generator';
const casesFile = fileURLToPath(new URL('./fixtures/examples/mock-data-generator/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface MockInput {
  count: number;
  seed: number;
  format: string;
}

interface MockCase {
  name: string;
  live: boolean;
  input: MockInput;
  expected: string | null;
  meta: string;
  format: string | null;
  download: { filename: string; type: string } | null;
  rowCount: number;
}

interface OutputSnapshot {
  text: string | null;
  meta: string | null;
  downloadText: string | null;
  downloadName: string | null;
  downloadHref: string | null;
}

async function loadCases(): Promise<MockCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: MockCase[] };
  return book.cases;
}

function byName(cases: MockCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. Count is the
// primary field on the landing stage; Seed and Format stay hidden until
// the first Mock Data Generator click opens the workspace, so open the
// stage first and wait for the Format combobox before touching them.
const countField = (page: Page) => page.getByRole('spinbutton', { name: 'Count', exact: true });
const seedField = (page: Page) => page.getByRole('spinbutton', { name: 'Seed', exact: true });
const formatSelect = (page: Page) => page.getByRole('combobox', { name: 'Format', exact: true });
const runButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function ensureWorkspace(page: Page) {
  if (!(await formatSelect(page).isVisible())) {
    await runButton(page).click();
    await expect(formatSelect(page)).toBeVisible();
  }
}

async function generate(page: Page, input: MockInput) {
  await ensureWorkspace(page);
  await countField(page).fill(String(input.count));
  await seedField(page).fill(String(input.seed));
  await formatSelect(page).selectOption(input.format);
  await runButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide
// a slip in the two-space JSON indent, the blank line before the
// TypeScript export, or the LF joins.
async function outputSnapshot(page: Page): Promise<OutputSnapshot> {
  return page.evaluate(() => {
    const link = document.querySelector('[data-wb-actions] a');
    return {
      text: document.querySelector('[data-wb-output] pre')?.textContent ?? null,
      meta: document.querySelector('[data-wb-meta]')?.textContent ?? null,
      downloadText: link?.textContent ?? null,
      downloadName: link?.getAttribute('download') ?? null,
      downloadHref: link?.getAttribute('href') ?? null,
    };
  });
}

// Poll on output text + meta + download href/text together: switching
// Format re-renders the same rows, JSON and CSV even share a meta line,
// and the blob href is recreated each run — a single signal could pass on
// the previous format's output before the new one lands. SQL and
// TypeScript return no download, so their snapshot must show no link.
function snapshotMatches(snapshot: OutputSnapshot, entry: MockCase): boolean {
  if (snapshot.text !== entry.expected || snapshot.meta !== entry.meta) return false;
  if (entry.download) {
    return snapshot.downloadText === `Download ${entry.download.filename}`
      && snapshot.downloadName === entry.download.filename
      && (snapshot.downloadHref?.startsWith('blob:') ?? false);
  }
  return snapshot.downloadText === null;
}

async function expectExactOutput(page: Page, entry: MockCase) {
  await expect.poll(() => outputSnapshot(page).then((snapshot) => snapshotMatches(snapshot, entry)), { timeout: 20_000 }).toBe(true);
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  if (entry.download) {
    const download = page.locator('[data-wb-actions]').getByRole('link', { name: `Download ${entry.download.filename}`, exact: true });
    await expect(download).toBeVisible();
    await expect(download).toHaveAttribute('download', entry.download.filename);
    await expect(download).toHaveAttribute('href', /^blob:/);
  } else {
    await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  }
}

test('mock-data-generator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/data-tools/mock-data-generator/');
});

test('mock-data-generator replay: the same seeded rows in json, csv, sql and typescript produce the exact text, meta and download state', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await generate(page, entry.input);
    await expectExactOutput(page, entry);
  }
  expect(uploads).toEqual([]);
});

test('mock-data-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for mock-data-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/mock-data-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mdg-guide')).toHaveCount(0);
});
