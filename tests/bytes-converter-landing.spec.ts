import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
// Installed Playwright types lag the runtime option; timers must keep
// advancing or the workbench stage never opens.
async function installFrozenClock(page: Page, time: string) {
  await (page.clock.install as (options: { time: Date; shouldAdvanceTime: boolean }) => Promise<void>)({
    time: new Date(time),
    shouldAdvanceTime: true,
  });
}


// The converter has no date input: every replay sets Size, From and To
// explicitly, so the asserted outputs do not depend on the clock. The page
// clock is still installed with shouldAdvanceTime so the workbench timers
// (debounced live runs, stage transitions) keep advancing. Expected outputs
// were verified by replicating the bytes-converter branch of
// src/tools/suite/calc-suite.ts in .scratch/bytes-converter-probe/probe.mjs.
const ROUTE = '/utilities-tools/bytes-converter/';

async function convertFromLanding(page: Page, value: string, from: string, to: string) {
  await page.getByRole('spinbutton', { name: 'Size', exact: true }).fill(value);
  // Live text tools run directly on the landing stage: the first click is the
  // action button itself (no Open-tool step). It opens the workspace, where
  // From/To appear; setting them and clicking again runs that conversion.
  await page.getByRole('button', { name: 'Convert Bytes', exact: true }).click();
  await page.getByLabel('From', { exact: true }).selectOption(from);
  await page.getByLabel('To', { exact: true }).selectOption(to);
  await page.getByRole('button', { name: 'Convert Bytes', exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

function rowValue(rows: string[][], unit: string) {
  return rows.find(([label]) => label === unit)?.[1];
}

test('bytes-converter landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/bytes-converter\/$/);
  await expect(page.getByRole('heading', { name: 'Bytes & Storage Converter', level: 1 })).toBeVisible();

  for (const id of ['convert-bytes', 'worked-examples', 'how-conversion-works', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.bc-steps');
  await expect(steps).toContainText('Size');
  await expect(steps).toContainText('Convert Bytes');
  await expect(steps).toContainText('From');
  await expect(steps).toContainText('To');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Worked examples carry the probe-verified outputs.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('1,024 MB = 1 GB');
  await expect(examples).toContainText('1,024 B = 1 KB');
  await expect(examples).toContainText('1 MB = 1,048,576 B');
  await expect(examples).toContainText('1.5 GB = 1,536 MB');
  await expect(examples).toContainText('0.976563 KB');

  // The full unit list from the code, with byte factors and the ×1,024 truth.
  const units = page.locator('section[aria-labelledby="how-conversion-works"]');
  for (const code of ['B', 'KB', 'MB', 'GB', 'TB', 'PB']) {
    await expect(units).toContainText(code);
  }
  await expect(units).toContainText('1,048,576');
  await expect(units).toContainText('1,073,741,824');
  await expect(units).toContainText('1,125,899,906,842,624');
  await expect(units).toContainText('×1,024, not ×1,000');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.bc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('Select matching source and target units.');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Bytes & Storage Converter', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('bytes-converter replay with starting values: 1,024 MB converts to 1 GB', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  // Default case: Size starts at 1024, From MB, To GB. One click on the
  // landing stage runs it.
  await page.getByRole('button', { name: 'Convert Bytes', exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('1,024 MB = 1 GB');
  expect(await outputRows(page)).toEqual([
    ['Unit', 'Value'],
    ['B', '1,073,741,824'],
    ['KB', '1,048,576'],
    ['MB', '1,024'],
    ['GB', '1'],
    ['TB', '0.000977'],
    ['PB', '0.000001'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('bytes-converter replay: 1,024 bytes is exactly 1 KB in this ×1,024 ladder', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await convertFromLanding(page, '1024', 'B', 'KB');
  await expect(page.locator('[data-wb-meta]')).toHaveText('1,024 B = 1 KB');
  const rows = await outputRows(page);
  expect(rowValue(rows, 'B')).toBe('1,024');
  expect(rowValue(rows, 'KB')).toBe('1');
  expect(rowValue(rows, 'MB')).toBe('0.000977');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('bytes-converter replay: 1 MB is 1,048,576 bytes, not 1,000,000', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await convertFromLanding(page, '1', 'MB', 'B');
  await expect(page.locator('[data-wb-meta]')).toHaveText('1 MB = 1,048,576 B');
  const rows = await outputRows(page);
  expect(rowValue(rows, 'B')).toBe('1,048,576');
  expect(rowValue(rows, 'KB')).toBe('1,024');
  expect(rowValue(rows, 'GB')).toBe('0.000977');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('bytes-converter replay: 1.5 GB converts to 1,536 MB', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await convertFromLanding(page, '1.5', 'GB', 'MB');
  await expect(page.locator('[data-wb-meta]')).toHaveText('1.5 GB = 1,536 MB');
  const rows = await outputRows(page);
  expect(rowValue(rows, 'B')).toBe('1,610,612,736');
  expect(rowValue(rows, 'MB')).toBe('1,536');
  expect(rowValue(rows, 'TB')).toBe('0.001465');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('bytes-converter replay: 1,000 bytes shows the binary division and 6-decimal rounding in KB', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await convertFromLanding(page, '1000', 'B', 'KB');
  await expect(page.locator('[data-wb-meta]')).toHaveText('1,000 B = 0.976563 KB');
  const rows = await outputRows(page);
  expect(rowValue(rows, 'KB')).toBe('0.976563');
  expect(rowValue(rows, 'MB')).toBe('0.000954');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('bytes-converter defines no refusal for an empty or negative size', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  // Clearing Size counts as 0 (the empty number field collects as null,
  // which the branch reads as 0) instead of stopping with an error.
  await convertFromLanding(page, '', 'B', 'KB');
  await expect(page.locator('[data-wb-meta]')).toHaveText('0 B = 0 KB');
  expect(await outputRows(page)).toEqual([
    ['Unit', 'Value'],
    ['B', '0'],
    ['KB', '0'],
    ['MB', '0'],
    ['GB', '0'],
    ['TB', '0'],
    ['PB', '0'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Negative values convert as negatives; the field sets no minimum.
  await convertFromLanding(page, '-1024', 'B', 'KB');
  await expect(page.locator('[data-wb-meta]')).toHaveText('-1,024 B = -1 KB');
  const rows = await outputRows(page);
  expect(rowValue(rows, 'B')).toBe('-1,024');
  expect(rowValue(rows, 'KB')).toBe('-1');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('bytes-converter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for bytes-converter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/bytes-converter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bc-section')).toHaveCount(0);
});
