import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
// Installed Playwright types lag the runtime option; timers must keep
// advancing or the workbench stage never opens.
async function installFrozenClock(page: Page, time: string) {
  await (page.clock.install as (options: { time: Date; shouldAdvanceTime: boolean }) => Promise<void>)({
    time: new Date(time),
    shouldAdvanceTime: true,
  });
}


// The converter has no date input: every replay sets Area, From and To
// explicitly, so the asserted outputs do not depend on the clock. The page
// clock is still installed with shouldAdvanceTime so the workbench timers
// (debounced live runs, stage transitions) keep advancing. Expected outputs
// were verified by replicating the area-converter branch of
// src/tools/suite/calc-suite.ts in .scratch/area-converter-probe/probe.mjs.
const ROUTE = '/utilities-tools/area-converter/';

async function convertFromLanding(page: Page, value: string, from: string, to: string) {
  await page.getByRole('spinbutton', { name: 'Area', exact: true }).fill(value);
  // Live text tools run directly on the landing stage: the first click is the
  // action button itself (no Open-tool step). It opens the workspace, where
  // From/To appear; setting them and clicking again runs that conversion.
  await page.getByRole('button', { name: 'Convert Area', exact: true }).click();
  await page.getByLabel('From', { exact: true }).selectOption(from);
  await page.getByLabel('To', { exact: true }).selectOption(to);
  await page.getByRole('button', { name: 'Convert Area', exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

function rowValue(rows: string[][], unit: string) {
  return rows.find(([label]) => label === unit)?.[1];
}

test('area-converter landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/area-converter/');
});

test('area-converter replay with starting values: 100 m2 converts to square feet', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  // Default case: Area starts at 100, From m2, To ft2. One click on the
  // landing stage runs it.
  await page.getByRole('button', { name: 'Convert Area', exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('100 m2 = 1,076.391042 ft2');
  expect(await outputRows(page)).toEqual([
    ['Unit', 'Value'],
    ['mm2', '100,000,000'],
    ['cm2', '1,000,000'],
    ['m2', '100'],
    ['ha', '0.01'],
    ['km2', '0.0001'],
    ['ft2', '1,076.391042'],
    ['acre', '0.024711'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('area-converter replay: 1 acre is exactly 43,560 square feet', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await convertFromLanding(page, '1', 'acre', 'ft2');
  await expect(page.locator('[data-wb-meta]')).toHaveText('1 acre = 43,560 ft2');
  const rows = await outputRows(page);
  expect(rowValue(rows, 'm2')).toBe('4,046.856422');
  expect(rowValue(rows, 'ha')).toBe('0.404686');
  expect(rowValue(rows, 'ft2')).toBe('43,560');
  expect(rowValue(rows, 'acre')).toBe('1');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('area-converter replay: 1,500 square feet convert to square metres', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await convertFromLanding(page, '1500', 'ft2', 'm2');
  await expect(page.locator('[data-wb-meta]')).toHaveText('1,500 ft2 = 139.35456 m2');
  const rows = await outputRows(page);
  expect(rowValue(rows, 'm2')).toBe('139.35456');
  expect(rowValue(rows, 'ha')).toBe('0.013935');
  expect(rowValue(rows, 'acre')).toBe('0.034435');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('area-converter replay: 1 hectare shows the 6-decimal display rounding in acres', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await convertFromLanding(page, '1', 'ha', 'acre');
  await expect(page.locator('[data-wb-meta]')).toHaveText('1 ha = 2.471054 acre');
  const rows = await outputRows(page);
  expect(rowValue(rows, 'ft2')).toBe('107,639.104167');
  expect(rowValue(rows, 'acre')).toBe('2.471054');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('area-converter defines no refusal for an empty or negative area', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  // Clearing Area counts as 0 (the empty number field collects as null,
  // which the branch reads as 0) instead of stopping with an error.
  await convertFromLanding(page, '', 'm2', 'ft2');
  await expect(page.locator('[data-wb-meta]')).toHaveText('0 m2 = 0 ft2');
  expect(await outputRows(page)).toEqual([
    ['Unit', 'Value'],
    ['mm2', '0'],
    ['cm2', '0'],
    ['m2', '0'],
    ['ha', '0'],
    ['km2', '0'],
    ['ft2', '0'],
    ['acre', '0'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Negative values convert as negatives; the field sets no minimum.
  await convertFromLanding(page, '-10', 'm2', 'ft2');
  await expect(page.locator('[data-wb-meta]')).toHaveText('-10 m2 = -107.639104 ft2');
  const rows = await outputRows(page);
  expect(rowValue(rows, 'm2')).toBe('-10');
  expect(rowValue(rows, 'acre')).toBe('-0.002471');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('area-converter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for area-converter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/area-converter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ar-section')).toHaveCount(0);
});
