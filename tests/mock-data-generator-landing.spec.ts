import { expectPublicGuide } from './public-guide';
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

test('mock-data-generator landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const workedNames = [
    'count=2 seed=42 json',
    'count=2 seed=42 csv',
    'count=2 seed=42 sql',
    'count=2 seed=42 typescript',
  ];

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/mock-data-generator\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  // Staging: Count shows on the landing stage; Seed and Format are
  // secondary fields hidden until the first run click opens the workspace.
  await expect(countField(page)).toBeVisible();
  await expect(seedField(page)).toBeHidden();
  await expect(formatSelect(page)).toBeHidden();

  for (const id of ['generate-steps', 'worked-examples', 'schema-and-formats', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide itself carries no trust phrases and no sample downloads.
  await expect(page.locator('.mdg-guide')).not.toContainText(BANNED_PHRASES);
  await expect(page.locator('.mdg-guide a[href^="/examples/"], .mdg-guide [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);

  // Steps quote the real controls and per-format download names.
  const steps = page.locator('section[aria-labelledby="generate-steps"] .mdg-steps');
  await expect(steps).toContainText('Count');
  await expect(steps).toContainText('Mock Data Generator');
  await expect(steps).toContainText('Seed');
  await expect(steps).toContainText('Format');
  await expect(steps).toContainText('Copy output');
  await expect(steps).toContainText('mock-data.json');
  await expect(steps).toContainText('mock-data.csv');

  // The four worked examples carry the probe-verified count=2 seed=42
  // output exactly, one shape per format.
  const snippets = await page.locator('section[aria-labelledby="worked-examples"] .mdg-snippet').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
  expect(snippets).toEqual(workedNames.map((name) => cases.get(name)!.expected));

  // Schema and format rules state only what the processor does.
  const schema = page.locator('section[aria-labelledby="schema-and-formats"]');
  await expect(schema).toContainText('created_at');
  await expect(schema).toContainText('INSERT INTO users (id, name, email, city, amount, active, created_at) VALUES (…);');
  await expect(schema).toContainText('export interface User');
  await expect(schema).toContainText('export const users: User[] =');
  await expect(schema).toContainText('Generated N mock INSERT(s).');
  await expect(schema).toContainText('1664525');
  await expect(schema).toContainText('mock-data.csv');

  // Limits flag the description-vs-code gap and the fixed names.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('users, orders and more');
  await expect(limits).toContainText('CREATE TABLE');
  await expect(limits).toContainText('interface User');
  await expect(limits).toContainText('clamped to 1–500');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.mdg-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('Generated N mock INSERT(s).');
  expect(detailsText).toContain('mock-data.json');
  expect(detailsText).toContain('mock-data.csv');
  expect(detailsText).toContain('no seed in it');
  expect(detailsText).toContain('fall through to');
  expect(detailsText).toContain('seed 0 and seed 42');

  // Processor-only shapes documented in the fixtures, never replayed live:
  // unknown/missing formats print JSON, the mock-csv sibling forces CSV,
  // and count/seed normalisation clamps before generating.
  const json = cases.get('count=2 seed=42 json')!;
  expect(cases.get('unknown format falls back to json')!.expected).toBe(json.expected);
  expect(cases.get('missing format falls back to json')!.expected).toBe(json.expected);
  expect(cases.get('count=2 seed=42 mock-csv sibling forces csv')!.expected).toBe(cases.get('count=2 seed=42 csv')!.expected);
  expect(cases.get('count 9999 clamps to 500')).toMatchObject({ rowCount: 500, meta: 'Generated 500 mock row(s) (seed 42).' });
  expect(cases.get('count 0 falls back to 10')).toMatchObject({ rowCount: 10, meta: 'Generated 10 mock row(s) (seed 42).' });
  expect(cases.get('seed 0 falls back to 42')!.expected).toBe(json.expected);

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
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });

  expect(uploads).toEqual([]);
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
