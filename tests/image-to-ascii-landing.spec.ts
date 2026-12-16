import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: gradient-strip.png (480 x 480 px, opaque) made by
// .scratch/image-to-ascii-probe/probe.mjs, which ports the processor in
// src/tools/suite/images-workbench-suite.ts:450-467 (slug 'image-to-ascii'):
//   cols = Math.max(24, Math.min(140, Math.round(num('width', 72))))
//   rows = Math.max(10, Math.round((height / width) * cols * 0.5))
//   ramp = '@%#*+=-:. ', lum = (0.299R + 0.587G + 0.114B) / 255,
//   char = ramp[min(9, floor(lum * 9))], text = lines.join('\n'), no download.
// Expected outputs live in tests/fixtures/examples/image-to-ascii/cases.json.
// The fixture's 20 px grey blocks are uniform and mid-ramp-band, and each
// output cell at width 24 (20 x 40 px) or 48 (10 x 20 px) sits inside one
// block, so the canvas resize step cannot flip a character between the
// probe's area-average model and an engine's centre-sample/bilinear filter.
// Sub-cell detail (the probe's single-pixel cases) is engine-dependent and
// is not replayed live. The fixture is a test asset, never served here.
const ROUTE = '/image-tools/image-to-ascii/';
const fixturePng = fileURLToPath(
  new URL('./fixtures/examples/image-to-ascii/gradient-strip.png', import.meta.url),
);
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/image-to-ascii/cases.json', import.meta.url),
);

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
  /entirely on your device/i,
  /100% local/i,
];

interface AsciiCase {
  name: string;
  description: string;
  source: { width: number; height: number };
  widthInput: number;
  cols: number;
  rows: number;
  meta: string;
  expected: string;
}

interface CaseBook {
  ramp: string;
  fixture: { file: string; width: number; height: number; blockWidthPx: number; levels: number[]; size: number };
  clampCases: { widthInput: number; cols: number }[];
  rowCases: { source: string; widthInput: number; cols: number; formulaRows: number; rows: number }[];
  cases: AsciiCase[];
  alphaCases: { name: string; rgba: number[]; cols: number; rows: number; meta: string; expected: string }[];
}

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

function byName(cases: AsciiCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

async function pixel(buffer: Buffer, x: number, y: number): Promise<number[]> {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

// Text outputs render as a <pre> inside [data-wb-output] (format 'code'),
// never a textarea. Raw textContent, not toContainText: the grid's spaces
// (the ramp's last character) and exact row contents are the assertion.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function runAtWidth(page: Page, width: string, expected: string, meta: string) {
  await page.getByRole('spinbutton', { name: 'Character width (columns)' }).fill(width);
  await page.locator('[data-wb-run]').click();
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect(page.locator('[data-wb-meta]')).toContainText(meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('image-to-ascii landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/image-to-ascii/');
});

// Live replay through the real controls. Staging: the width spinbutton is a
// secondary (hidden-on-landing) field, revealed when the chosen file opens
// the workspace; liveRun is false, so the run is the explicit [data-wb-run]
// click. Output is read from the <pre> textContent (see outputText above).
// Width 10 also replays to prove the processor-side clamp to 24 columns.
test('image-to-ascii fixture runs through the real controls at widths 24, 48 and clamped 10', async ({ page }) => {
  test.setTimeout(90_000);
  const book = await loadCases();
  const cases = byName(book.cases);
  const gradient24 = cases.get('gradient-strip-width24')!;
  const gradient48 = cases.get('gradient-strip-width48')!;

  await page.goto(ROUTE);
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  const width = page.getByRole('spinbutton', { name: 'Character width (columns)' });
  await expect(width).toBeVisible();
  await expect(width).toHaveValue('72');

  await runAtWidth(page, '24', gradient24.expected, '24 × 12 ASCII character grid');
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  await runAtWidth(page, '48', gradient48.expected, '48 × 24 ASCII character grid');

  // Below the registered minimum: the processor clamps to 24 columns in code.
  await runAtWidth(page, '10', gradient24.expected, '24 × 12 ASCII character grid');
});

// Documented but not forced here: "Canvas 2D context is unavailable." cannot
// be produced through the real controls.
test('image-to-ascii refuses a run with no file and an undecodable file, with no grid output', async ({ page }) => {
  test.setTimeout(90_000);

  await page.goto('/app/image-to-ascii/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image file first.', { timeout: 20_000 });

  await page.goto(ROUTE);
  await page.locator('input[type=file]').setInputFiles({
    name: 'gradient-strip.png',
    mimeType: 'image/png',
    buffer: Buffer.from('not a png'),
  });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
  expect(((await page.locator('[data-wb-error]').textContent()) ?? '').trim().length).toBeGreaterThan(0);
  await expect(page.locator('[data-wb-output] pre')).toHaveCount(0);
});

test('image-to-ascii landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for image-to-ascii stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/image-to-ascii/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ia-section')).toHaveCount(0);
});
