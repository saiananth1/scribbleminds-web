import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// csv-chart is a workbench tool (registry.ts makeJellyTool, suite 'data'), so
// its run button is [data-wb-run]; [data-run] belongs to BrowserWorkflow
// tools and does not exist here. Fields: textarea input, select type
// (bar/line/pie), number valueColumn (initial 1), text title. There is no
// file/import field on this tool.
//
// Fixtures are probe-generated (.scratch/csv-chart-probe/probe.mjs replicating
// detectDelimiter/parseCsv and the csv-chart branch of
// src/tools/suite/data-extras.ts; the probe SVG is character-identical to the
// processor string). input.csv is 44 bytes; expected-bar.svg is the exact
// 820-byte processor output for it at type bar, valueColumn 1, title
// "Visitors by month": bars of heights 66/132/198/264 at widths 128.
const ROUTE = '/data-tools/csv-chart/';
const inputCsv = fileURLToPath(new URL('./fixtures/examples/csv-chart/input.csv', import.meta.url));
const expectedSvgPath = fileURLToPath(new URL('./fixtures/examples/csv-chart/expected-bar.svg', import.meta.url));
const casesFile = fileURLToPath(new URL('./fixtures/examples/csv-chart/cases.json', import.meta.url));
const EMPTY_ERROR = 'Enter CSV text (or import a .csv file) first.';
const NO_ROWS_ERROR = 'No chartable rows found.';

interface ChartCases {
  fixtureCsv: string;
  bar: { meta: string; svgBytes: number; rects: { x: number; y: number; width: number; height: number }[]; texts: string[] };
  line: { meta: string; points: string; circles: number };
  pie: { meta: string; fills: string[]; firstSweep: string };
}

async function loadCases(): Promise<ChartCases> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as ChartCases;
}

// First run click on the landing stage opens the workspace (and runs the
// empty starting input, showing the empty error); only then are the Type,
// valueColumn and title controls visible.
async function openStage(page: Page) {
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('textarea[name="input"]')).toBeVisible();
  await expect(page.locator('select[name="type"]')).toBeVisible();
}

async function runChart(page: Page) {
  await page.locator('[data-wb-run]').click();
}

test('csv-chart landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/data-tools/csv-chart/');
});

test('csv-chart fixture runs through the real controls: exact bar SVG download, line and pie geometry', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = await loadCases();
  const expectedSvg = await readFile(expectedSvgPath);
  const fixtureCsv = await readFile(inputCsv, 'utf-8');

  await page.goto(ROUTE);
  await openStage(page);
  await page.locator('textarea[name="input"]').fill(fixtureCsv);
  await page.locator('select[name="type"]').selectOption('bar');
  await page.locator('input[name="valueColumn"]').fill('1');
  await page.locator('input[name="title"]').fill('Visitors by month');
  await runChart(page);

  await expect(page.locator('[data-wb-meta]')).toHaveText(cases.bar.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  await expect(page.locator('[data-wb-output] pre')).toHaveText(expectedSvg.toString('utf-8'));

  const link = page.getByRole('link', { name: 'Download csv-chart.svg', exact: true });
  await expect(link).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('csv-chart.svg');
  const downloaded = await readFile((await download.path())!);
  expect(downloaded.equals(expectedSvg)).toBe(true);

  // Same rows as a line chart: one polyline through the scaled maxima path.
  await page.locator('select[name="type"]').selectOption('line');
  await runChart(page);
  await expect(page.locator('[data-wb-meta]')).toHaveText(cases.line.meta);
  const lineOutput = await page.locator('[data-wb-output] pre').textContent();
  expect(lineOutput).toContain(`<polyline points="${cases.line.points}"`);
  expect(lineOutput!.match(/<circle/g)).toHaveLength(cases.line.circles);
  expect(lineOutput).toContain('<circle cx="48" cy="246" r="4" fill="#2251ff"/>');
  expect(lineOutput).toContain('<circle cx="592" cy="48" r="4" fill="#2251ff"/>');

  // Same rows as a pie: first slice path and colour cycle, title text only
  // (pie charts draw no category labels).
  await page.locator('select[name="type"]').selectOption('pie');
  await runChart(page);
  await expect(page.locator('[data-wb-meta]')).toHaveText(cases.pie.meta);
  const pieOutput = await page.locator('[data-wb-output] pre').textContent();
  expect(pieOutput).toContain(`<path d="${cases.pie.firstSweep}" fill="#2251ff" stroke="#fff"/>`);
  for (const fill of cases.pie.fills) {
    expect(pieOutput).toContain(`fill="${fill}"`);
  }
  expect(pieOutput).toContain('>Visitors by month</text>');
  expect(pieOutput).not.toContain('>Jan</text>');

  expect(uploads).toEqual([]);
});

test('csv-chart defines zero points instead of refusing: non-numeric values, clamped value column, semicolon delimiter', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);
  await openStage(page);

  // Non-numeric and negative values do not refuse: abc charts at height 0,
  // -50 charts at the same height as +50; no error is shown.
  await page.locator('textarea[name="input"]').fill('label,score\nAlpha,100\nBeta,abc\nGamma,-50\n');
  await page.locator('select[name="type"]').selectOption('bar');
  await page.locator('input[name="valueColumn"]').fill('1');
  await page.locator('input[name="title"]').fill('');
  await runChart(page);
  await expect(page.locator('[data-wb-meta]')).toHaveText('bar chart of “score” by “label” (3 points).');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  const mixed = await page.locator('[data-wb-output] pre').textContent();
  expect(mixed).toContain('height="264"');
  expect(mixed).toContain('height="0"');
  expect(mixed).toContain('height="132"');
  expect(mixed).toContain('>CSV Chart</text>');

  // Value column index past the last column clamps to the last column.
  await page.locator('textarea[name="input"]').fill('label,a,b\nJan,10,999\nFeb,20,888\n');
  await page.locator('input[name="valueColumn"]').fill('99');
  await runChart(page);
  await expect(page.locator('[data-wb-meta]')).toHaveText('bar chart of “b” by “label” (2 points).');
  const clamped = await page.locator('[data-wb-output] pre').textContent();
  expect(clamped).toContain('height="264"');

  // Semicolon header line: the delimiter is detected from the first line.
  await page.locator('textarea[name="input"]').fill('label;score\nJan;10\nFeb;20\n');
  await page.locator('input[name="valueColumn"]').fill('1');
  await runChart(page);
  await expect(page.locator('[data-wb-meta]')).toHaveText('bar chart of “score” by “label” (2 points).');
  const semi = await page.locator('[data-wb-output] pre').textContent();
  expect(semi).toContain('height="264"');
  expect(semi).toContain('height="132"');
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  expect(uploads).toEqual([]);
});

test('csv-chart refusals: empty input and header-only / empty-label rows show the processor messages and offer no download', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(ROUTE);
  await openStage(page);

  await page.locator('textarea[name="input"]').fill('');
  await runChart(page);
  await expect(page.locator('[data-wb-error]')).toHaveText(EMPTY_ERROR);
  await expect(page.getByRole('link', { name: 'Download csv-chart.svg' })).toHaveCount(0);

  await page.locator('textarea[name="input"]').fill('  \n  \n');
  await runChart(page);
  await expect(page.locator('[data-wb-error]')).toHaveText(EMPTY_ERROR);
  await expect(page.getByRole('link', { name: 'Download csv-chart.svg' })).toHaveCount(0);

  await page.locator('textarea[name="input"]').fill('month,visitors\n');
  await runChart(page);
  await expect(page.locator('[data-wb-error]')).toHaveText(NO_ROWS_ERROR);
  await expect(page.getByRole('link', { name: 'Download csv-chart.svg' })).toHaveCount(0);

  await page.locator('textarea[name="input"]').fill('month,visitors\n,25\n,50\n');
  await runChart(page);
  await expect(page.locator('[data-wb-error]')).toHaveText(NO_ROWS_ERROR);
  await expect(page.getByRole('link', { name: 'Download csv-chart.svg' })).toHaveCount(0);
});

test('csv-chart landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for csv-chart stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/csv-chart/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cg-guide')).toHaveCount(0);
});
