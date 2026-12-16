import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-extras.ts, ascii-table branch) builds
// rows for codes 0-127 with Char/Dec/Hex/Oct/Binary/Name, renders codes
// 0-31 and 127 as ␣ with the generic Name CONTROL, and filters by a
// lowercased substring match on `${char} ${dec} ${name}`. Every expected
// row below (and the full-table fixture) was verified by replicating that
// logic in .scratch/ascii-table-probe/probe.mjs. The fixture is a test
// asset holding the processor's own unfiltered rows, not a published
// example download.
const ROUTE = '/developer-tools/ascii-table/';
const ACTION = 'ASCII Table';
const fullTable = fileURLToPath(
  new URL('./fixtures/examples/ascii-table/full-table.json', import.meta.url),
);

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

const headerRow = ['Char', 'Dec', 'Hex', 'Oct', 'Binary', 'Name'];
const rowA = ['A', '65', '0x41', '0101', '01000001', 'letter'];
const rowSpace = [' ', '32', '0x20', '040', '00100000', 'SPACE'];
const rowLineFeed = ['␣', '10', '0x0A', '012', '00001010', 'CONTROL'];
const rowDelete = ['␣', '127', '0x7F', '0177', '01111111', 'CONTROL'];

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent ?? '')),
  );
}

async function runSearch(page: Page, input: string) {
  await page.getByLabel('Input text').fill(input);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function expectRows(page: Page, expected: string[][]) {
  await expect.poll(async () => outputRows(page), { timeout: 20_000 }).toEqual(expected);
}

test('ascii-table landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/ascii-table/');
});

test('ascii-table replay: empty search prints the full 128-row table from the fixture', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  const expected = JSON.parse(await readFile(fullTable, 'utf8')) as string[][];
  expect(expected).toHaveLength(129);
  expect(expected[0]).toEqual(headerRow);
  await expect.poll(async () => page.locator('[data-wb-meta]').textContent(), { timeout: 20_000 }).toBe('128 ASCII character(s).');
  await expectRows(page, expected);
  const rows = await outputRows(page);
  expect(rows).toContainEqual(rowSpace);
  expect(rows).toContainEqual(rowLineFeed);
  expect(rows).toContainEqual(rowDelete);
  // Rows-only result: no Copy output button and no download link.
  await expect(page.getByRole('button', { name: 'Copy output', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('ascii-table replay: decimal search isolates one row; hex and control-name searches find none', async ({ page }) => {
  await page.goto(ROUTE);

  await runSearch(page, '65');
  await expect.poll(async () => page.locator('[data-wb-meta]').textContent(), { timeout: 20_000 }).toBe('1 ASCII character(s).');
  await expectRows(page, [headerRow, rowA]);

  // The printed hex/octal/binary strings are not searchable text.
  await runSearch(page, '0x41');
  await expect.poll(async () => page.locator('[data-wb-meta]').textContent(), { timeout: 20_000 }).toBe('0 ASCII character(s).');
  await expectRows(page, [headerRow]);

  await runSearch(page, 'LF');
  await expect.poll(async () => page.locator('[data-wb-meta]').textContent(), { timeout: 20_000 }).toBe('0 ASCII character(s).');
  await expectRows(page, [headerRow]);

  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('ascii-table replay: category searches return their full groups (SPACE 1, CONTROL 33)', async ({ page }) => {
  await page.goto(ROUTE);

  await runSearch(page, 'SPACE');
  await expect.poll(async () => page.locator('[data-wb-meta]').textContent(), { timeout: 20_000 }).toBe('1 ASCII character(s).');
  await expectRows(page, [headerRow, rowSpace]);

  await runSearch(page, 'CONTROL');
  await expect.poll(async () => page.locator('[data-wb-meta]').textContent(), { timeout: 20_000 }).toBe('33 ASCII character(s).');
  await expect.poll(async () => (await outputRows(page)).length, { timeout: 20_000 }).toBe(34);
  const rows = await outputRows(page);
  expect(rows).toContainEqual(rowLineFeed);
  expect(rows).toContainEqual(rowDelete);
  expect(rows.filter((row) => row[5] === 'CONTROL')).toHaveLength(33);

  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('ascii-table landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for ascii-table stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/ascii-table/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.at-section')).toHaveCount(0);
});
