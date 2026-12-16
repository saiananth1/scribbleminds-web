import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 160 x 40 px PNG with eight opaque 20 px blocks (black, blue, red,
// gray 128, rust rgb(200,120,60), green, gray 240, white), made by
// .scratch/halftone-generator-probe/probe.mjs. The processor (src/tools/suite/images-extras.ts,
// slug 'halftone-generator') draws canvas circles, so its arc anti-aliasing cannot be replicated
// pixel-exactly in Node. The probe instead mirrors the coded geometry: centres at cell/2 stepping
// by cell, one sampled pixel at (floor(x), floor(y)), lum = (0.299R + 0.587G + 0.114B) / 255,
// radius = max(0, (1 - lum) * (cell / 2) * 0.95), drawn only when radius > 0.4, on #ffffff paper
// with #051c2c dots. Only cell-centre pixels are asserted live, and only where the outcome is
// solid regardless of rasterisation: radii of 1.9618 px or more at Cell size 10 (3.9235 px or
// more at Cell size 20), where the sampled pixel square lies fully inside the circle, or no dot
// at all. Gray 240 at Cell size 20 (radius 0.5588) is deliberately not asserted: its centre pixel
// is only partly covered. It is never served from the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/halftone-generator/tones.png', import.meta.url));

const DOT = [5, 28, 44, 255] as const;
const PAPER = [255, 255, 255, 255] as const;

// First-row sample points at the default Cell size 10: block centres x = block*20 + 5, y = 5.
const CENTRES = [
  { name: 'black', x: 5, y: 5, input: [0, 0, 0, 255], atDefault: DOT },
  { name: 'blue', x: 25, y: 5, input: [0, 0, 255, 255], atDefault: DOT },
  { name: 'red', x: 45, y: 5, input: [255, 0, 0, 255], atDefault: DOT },
  { name: 'gray128', x: 65, y: 5, input: [128, 128, 128, 255], atDefault: DOT },
  { name: 'rust', x: 85, y: 5, input: [200, 120, 60, 255], atDefault: DOT },
  { name: 'green', x: 105, y: 5, input: [0, 255, 0, 255], atDefault: DOT },
  { name: 'gray240', x: 125, y: 5, input: [240, 240, 240, 255], atDefault: PAPER },
  { name: 'white', x: 145, y: 5, input: [255, 255, 255, 255], atDefault: PAPER },
] as const;

// Sample points at Cell size 20: one centre per block, x = block*20 + 10, y = 10.
const AT_20 = [
  { name: 'black', x: 10, y: 10, expected: DOT },
  { name: 'blue', x: 30, y: 10, expected: DOT },
  { name: 'red', x: 50, y: 10, expected: DOT },
  { name: 'gray128', x: 70, y: 10, expected: DOT },
  { name: 'rust', x: 90, y: 10, expected: DOT },
  { name: 'green', x: 110, y: 10, expected: DOT },
  { name: 'white', x: 150, y: 10, expected: PAPER },
] as const;

const CORNERS = [
  { x: 0, y: 0 },
  { x: 159, y: 0 },
  { x: 0, y: 39 },
  { x: 159, y: 39 },
] as const;

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
  /entirely on your device/i,
  /100% local/i,
];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function applyHalftone(page: Page) {
  const filename = 'tones-halftone.png';
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('halftone-generator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/halftone-generator/');
});

test('halftone-generator fixture runs through the real controls: cell-centre pixels at Cell size 10 and 20', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/halftone-generator/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  // Choosing the file opens the workspace stage, revealing the Cell size field that is hidden
  // on the landing stage; the first run below is at its starting value.
  const cellSize = page.locator('[name="cellSize"]');
  await expect(cellSize).toBeVisible();
  await expect(cellSize).toHaveValue('10');

  // Default run: no control is touched, so Cell size 10 applies.
  const atDefault = await applyHalftone(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Halftone rendered with 10px cells.');
  await expect(sharp(atDefault).metadata()).resolves.toMatchObject({ format: 'png', width: 160, height: 40 });
  for (const centre of CENTRES) {
    expect(await pixel(atDefault, centre.x, centre.y), centre.name).toEqual([...centre.atDefault]);
  }
  for (const corner of CORNERS) {
    expect(await pixel(atDefault, corner.x, corner.y), `corner ${corner.x},${corner.y}`).toEqual([...PAPER]);
  }

  // Custom run: Cell size 20 now that the stage is open, then run again. Gray 240 is not
  // asserted here (radius 0.5588 only partly covers its centre pixel).
  await cellSize.fill('20');
  await expect(cellSize).toHaveValue('20');

  const at20 = await applyHalftone(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Halftone rendered with 20px cells.');
  await expect(sharp(at20).metadata()).resolves.toMatchObject({ format: 'png', width: 160, height: 40 });
  for (const centre of AT_20) {
    expect(await pixel(at20, centre.x, centre.y), centre.name).toEqual([...centre.expected]);
  }
  for (const corner of CORNERS) {
    expect(await pixel(at20, corner.x, corner.y), `corner ${corner.x},${corner.y}`).toEqual([...PAPER]);
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('halftone-generator refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not screened.
  await page.goto('/image-tools/halftone-generator/');
  await page.locator('input[type=file]').setInputFiles({ name: 'tones.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/halftone-generator/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/halftone-generator/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image first.');
});

test('halftone-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/halftone-generator/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for halftone-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/halftone-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ht-section')).toHaveCount(0);
});
