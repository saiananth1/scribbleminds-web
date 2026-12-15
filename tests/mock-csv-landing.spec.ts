import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// mock-csv is a jelly workbench tool (registry.ts:3921, suite 'data'):
// number fields Count (initial 10) and Seed (initial 42), action
// "Mock CSV Generator", run via [data-wb-run]. The processor
// (src/tools/suite/data-extras.ts:130-138) forces CSV format, clamps
// Count with Math.max(1, Math.min(500, Math.round(Number(count) || 10))),
// rounds Seed with Math.round(Number(seed) || 42), and renders the fixed
// mockRows schema (id, name, email, city, amount, active, created_at)
// through toCsv with a mock-data.csv download. Every expectation comes
// from tests/fixtures/examples/mock-csv/cases.json, written by
// .scratch/mock-csv-probe/probe.mjs, a verbatim port of seededRandom
// (data-extras.ts:65), mockRows (:73) and toCsv (:39) whose first rows
// were also hand-traced from the LCG states in the probe comments.
const ROUTE = '/data-tools/mock-csv/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/mock-csv/cases.json', import.meta.url));

interface MockCsvCase {
  name: string;
  input: { count: number; seed: number };
  meta: string;
  text: string;
  bytes: number;
  endsWithLf: boolean;
}

interface MockCsvBook {
  headers: string[];
  filename: string;
  cases: MockCsvCase[];
  clamps: { input: number | string; count: number; meta: string; note: string }[];
  seeds: { input: number | string; seed: number; state0: number; meta: string; note: string; bytes: number }[];
}

async function loadCases(): Promise<MockCsvBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as MockCsvBook;
}

const countField = (page: Page) => page.getByRole('spinbutton', { name: 'Count', exact: true });
const seedField = (page: Page) => page.getByRole('spinbutton', { name: 'Seed', exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

// Staging: Count is the first field and shows on the landing stage; Seed
// is secondary and stays hidden until the first run click opens the
// workspace (that click generates the defaults, which the explicit run
// below then replaces).
async function generate(page: Page, count: string, seed: string) {
  if (!(await seedField(page).isVisible())) {
    await runButton(page).click();
    await expect(seedField(page)).toBeVisible();
  }
  await countField(page).fill(count);
  await seedField(page).fill(seed);
  await runButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation would hide
// a missing header, a wrong separator or the no-trailing-line-feed truth.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, expected: string, meta: string) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect(page.locator('[data-wb-meta]')).toHaveText(meta, { timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('mock-csv landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();
  const worked = book.cases[0];

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/mock-csv\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Mock CSV Generator');

  for (const id of ['generate-rows', 'fixed-columns', 'worked-example', 'limits-and-details']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide itself carries no trust phrases and no landing downloads.
  // (The tool's own mock-data.csv download in the workspace actions is a
  // processor output, asserted in the replay test below.)
  const guideText = (await page.locator('.mc-guide').textContent())!.toLowerCase();
  for (const banned of [
    'runs in your browser',
    'no sign-up required',
    'no sign up required',
    'original stays intact',
    'no uploads required',
    'zero uploads',
    'never leaves your browser',
    'not uploaded',
  ]) {
    expect(guideText).not.toContain(banned);
  }
  await expect(page.locator('.mc-guide a[href^="/examples/"], .mc-guide a[download], .mc-guide a[href$=".csv"]')).toHaveCount(0);
  // Detail stays in a closed <details>.
  const details = page.locator('.mc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('.mc-technical:not([open])')).toHaveCount(1);

  // Fixture truths: fixed headers, worked text and sizes verbatim from
  // the probe, no trailing line feed after the last row.
  expect(book.headers).toEqual(['id', 'name', 'email', 'city', 'amount', 'active', 'created_at']);
  expect(book.filename).toBe('mock-data.csv');
  expect(worked.input).toEqual({ count: 3, seed: 42 });
  expect(worked.meta).toBe('Generated 3 mock row(s) (seed 42).');
  expect(Buffer.byteLength(worked.text, 'utf8')).toBe(worked.bytes);
  expect(worked.endsWithLf).toBe(false);
  expect(worked.text.endsWith('\n')).toBe(false);
  expect(worked.text.startsWith('id,name,email,city,amount,active,created_at\n')).toBe(true);

  // The worked example shows the exact probed CSV, labelled as generated
  // samples rather than real people.
  const example = page.locator('section[aria-labelledby="worked-example"]');
  expect(await example.locator('.mc-output').textContent()).toBe(worked.text);
  await expect(example).toContainText(worked.meta);
  await expect(example).toContainText('Downloading saves the same text as mock-data.csv');
  await expect(example).toContainText('generated sample rows, not real people');

  // Steps quote the real controls and staging: Count visible first, Seed
  // secondary, fixed columns with no schema field to choose.
  const steps = page.locator('section[aria-labelledby="generate-rows"]').locator('.mc-steps');
  await expect(steps).toContainText('Count');
  await expect(steps).toContainText('Seed');
  await expect(steps).toContainText('Mock CSV Generator');
  await expect(steps).toContainText('secondary field');
  await expect(steps).toContainText('mock-data.csv');
  // Initial values read from the inputs directly: Seed is hidden on this
  // stage, so a visibility-bound assertion would not reach it.
  expect(await page.locator('input[name="count"]').evaluate((el) => (el as HTMLInputElement).value)).toBe('10');
  expect(await page.locator('input[name="seed"]').evaluate((el) => (el as HTMLInputElement).value)).toBe('42');

  // Schema table carries the verified per-column rules from mockRows.
  const schema = page.locator('section[aria-labelledby="fixed-columns"]');
  const headerCells = (await schema.locator('.mc-schema tbody th').allTextContents()).map((v) => v.trim());
  expect(headerCells).toEqual(book.headers);
  await expect(schema).toContainText('built-in list of 20');
  await expect(schema).toContainText('built-in list of 16');
  await expect(schema).toContainText('example.com');
  await expect(schema).toContainText('mail.org');
  await expect(schema).toContainText('corp.net');
  await expect(schema).toContainText('team.io');
  await expect(schema).toContainText('New York');
  await expect(schema).toContainText('Seoul');
  await expect(schema).toContainText('does not force a trailing zero');
  await expect(schema).toContainText('above 0.35');
  await expect(schema).toContainText('year is always 2026');
  await expect(schema).toContainText('no day past the 28th');

  // Limits state the clamp and seed fallbacks the processor applies.
  const limits = page.locator('section[aria-labelledby="limits-and-details"]');
  await expect(limits).toContainText('clamped to 1 to 500');
  await expect(limits).toContainText('falls back to 10 rows');
  await expect(limits).toContainText('Seed 8');
  await expect(limits).toContainText('(seed -7)');
  await expect(limits).toContainText('only Count and Seed');

  // Closed detail carries the PRNG and rendering rules.
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('1664525');
  expect(detailsText).toContain('1013904223');
  expect(detailsText).toContain('4294967289');
  expect(detailsText).toContain('mock-data.csv');
  expect(detailsText).toContain('text/csv');
  expect(detailsText).toContain('no trailing line feed');

  // Visible FAQs and structured data align 1:1 when FAQs exist.
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph']?.find((node: { '@type': string }) => node['@type'] === 'FAQPage');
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

test('mock-csv replay: exact CSV, meta and download for Count 3 Seed 42, determinism, then Count 2 Seed 7', async ({ page }) => {
  test.setTimeout(180_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();
  const worked = book.cases[0];
  const second = book.cases[1];
  expect(worked.name).toBe('count 3 seed 42 (worked example)');
  expect(second.input).toEqual({ count: 2, seed: 7 });

  await page.goto(ROUTE);

  // Staging check: Count shows on the landing stage, Seed stays hidden
  // until the first run click opens the workspace.
  await expect(countField(page)).toBeVisible();
  await expect(seedField(page)).toBeHidden();

  await generate(page, '3', '42');
  await expect(seedField(page)).toBeVisible();
  await expectExactOutput(page, worked.text, worked.meta);

  // The tool's own download carries byte-identical text under the fixed
  // processor filename.
  const link = page.locator('[data-wb-actions]').getByRole('link', { name: 'Download mock-data.csv', exact: true });
  await expect(link).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('mock-data.csv');
  const downloaded = await readFile((await download.path())!);
  expect(downloaded.toString('utf-8')).toBe(worked.text);
  expect(downloaded.length).toBe(worked.bytes);

  // Determinism: re-running the same Count and Seed reproduces the
  // identical text and meta.
  await runButton(page).click();
  await expectExactOutput(page, worked.text, worked.meta);
  expect(await outputText(page)).toBe(worked.text);

  // Second probed case through the same controls.
  await generate(page, '2', '7');
  await expectExactOutput(page, second.text, second.meta);

  // Processor seed fallback, live: Seed 0 with Count 2 replays the first
  // two Seed 42 data rows (the prefix of the worked example), because
  // Number(0) || 42 makes the processor use 42.
  await generate(page, '2', '0');
  const seedZeroText = worked.text.split('\n').slice(0, 3).join('\n');
  await expectExactOutput(page, seedZeroText, 'Generated 2 mock row(s) (seed 42).');

  expect(uploads).toEqual([]);
});

test('mock-csv landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for mock-csv stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/mock-csv/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mc-guide')).toHaveCount(0);
});
