import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, aspect-ratio branch) has no
// refusal path: each side is rounded to the nearest whole number, raised to at
// least 1, simplified by GCD, and always produces a heading line plus five
// rows. Expected outputs below were verified by replicating that arithmetic
// exactly in .scratch/aspect-ratio-probe/probe.mjs. The fixture under
// tests/fixtures/examples/aspect-ratio/ is the exact meta/rows for the
// defaults (1920 × 1080); it is a test asset, not a published example download.
const ROUTE = '/utilities-tools/aspect-ratio/';
const defaultExpected = fileURLToPath(
  new URL('./fixtures/examples/aspect-ratio/expected-default.json', import.meta.url),
);

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculateFromLanding(page: Page, width: string, height: string) {
  await page.getByLabel('Width (px)', { exact: true }).fill(width);
  await page.getByLabel('Height (px)', { exact: true }).fill(height);
  // Live text tools run directly on the landing stage: one click calculates.
  await page.getByRole('button', { name: 'Calculate Ratio', exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('aspect-ratio landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/aspect-ratio/');
});

test('aspect-ratio replay with the defaults: 1920 × 1080 is 16:9', async ({ page }) => {
  const expected = JSON.parse(await readFile(defaultExpected, 'utf8'));
  await page.goto(ROUTE);
  await page.getByRole('button', { name: 'Calculate Ratio', exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText(expected.meta);
  expect(await outputRows(page)).toEqual(expected.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('aspect-ratio replay: 1200 × 800 is 3:2', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, '1200', '800');
  await expect(page.locator('[data-wb-meta]')).toHaveText('1200 × 800 → Ratio 3:2');
  expect(await outputRows(page)).toEqual([
    ['Property', 'Value'],
    ['Simplified Ratio', '3:2'],
    ['Decimal Ratio', '1.5000'],
    ['Total Pixels', '960,000 px (0.96 MP)'],
    ['720p equivalent width', '1080 × 720'],
    ['1080p equivalent width', '1620 × 1080'],
  ]);
});

test('aspect-ratio replay: odd numbers 1366 × 768 stay exact at 683:384, not rounded to 16:9', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, '1366', '768');
  await expect(page.locator('[data-wb-meta]')).toHaveText('1366 × 768 → Ratio 683:384');
  expect(await outputRows(page)).toEqual([
    ['Property', 'Value'],
    ['Simplified Ratio', '683:384'],
    ['Decimal Ratio', '1.7786'],
    ['Total Pixels', '1,049,088 px (1.05 MP)'],
    ['720p equivalent width', '1281 × 720'],
    ['1080p equivalent width', '1921 × 1080'],
  ]);
});

test('aspect-ratio replay: decimal inputs round to whole numbers first (1920.4 × 1080.6 becomes 1920 × 1081)', async ({ page }) => {
  await page.goto(ROUTE);
  await calculateFromLanding(page, '1920.4', '1080.6');
  await expect(page.locator('[data-wb-meta]')).toHaveText('1920 × 1081 → Ratio 1920:1081');
  expect(await outputRows(page)).toEqual([
    ['Property', 'Value'],
    ['Simplified Ratio', '1920:1081'],
    ['Decimal Ratio', '1.7761'],
    ['Total Pixels', '2,075,520 px (2.08 MP)'],
    ['720p equivalent width', '1279 × 720'],
    ['1080p equivalent width', '1918 × 1080'],
  ]);
});

test('aspect-ratio defines no refusal: zero, negative and empty sides clamp to 1', async ({ page }) => {
  await page.goto(ROUTE);

  // Zero width clamps to 1; height is untouched.
  await calculateFromLanding(page, '0', '1080');
  await expect(page.locator('[data-wb-meta]')).toHaveText('1 × 1080 → Ratio 1:1080');
  expect(await outputRows(page)).toEqual([
    ['Property', 'Value'],
    ['Simplified Ratio', '1:1080'],
    ['Decimal Ratio', '0.0009'],
    ['Total Pixels', '1,080 px (0.00 MP)'],
    ['720p equivalent width', '1 × 720'],
    ['1080p equivalent width', '1 × 1080'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Both sides empty read as 0, then clamp to 1 × 1.
  await calculateFromLanding(page, '', '');
  await expect(page.locator('[data-wb-meta]')).toHaveText('1 × 1 → Ratio 1:1');
  expect(await outputRows(page)).toEqual([
    ['Property', 'Value'],
    ['Simplified Ratio', '1:1'],
    ['Decimal Ratio', '1.0000'],
    ['Total Pixels', '1 px (0.00 MP)'],
    ['720p equivalent width', '720 × 720'],
    ['1080p equivalent width', '1080 × 1080'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Negative sides clamp the same way.
  await calculateFromLanding(page, '-50', '-80');
  await expect(page.locator('[data-wb-meta]')).toHaveText('1 × 1 → Ratio 1:1');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('aspect-ratio landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for aspect-ratio stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/aspect-ratio/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ar-section')).toHaveCount(0);
});
