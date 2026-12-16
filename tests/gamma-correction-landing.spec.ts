import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 300 x 60 px PNG with five opaque 60 px blocks (black, gray 64, gray 128,
// rust rgb(200,120,60), white), made by .scratch/gamma-correction-probe/probe.mjs.
// The processor (src/tools/suite/images-extras.ts, slug 'gamma-correction') clamps gamma to
// 0.1..4 (default 1.4), builds lut[i] = Math.round(255 * (i / 255) ** (1 / gamma)) in a
// Uint8ClampedArray, and replaces only the red, green and blue bytes with lut[byte].
// That arithmetic is plain JS evaluated the same way in the browser and in the Node probe, and
// the opaque PNG fixture decodes to exact integer pixels, so the centre values below are
// asserted exactly for both gamma values. The closest pre-rounding channel to a .5 boundary is
// gray 128 at gamma 2.2 (186.415, 0.085 away); a correctly-rounded IEEE double evaluation of
// the same expression lands on the same side of it. It is never served from the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/gamma-correction/swatches.png', import.meta.url));

const CENTRES = [
  { name: 'black', x: 30, y: 30, input: [0, 0, 0, 255] },
  { name: 'gray64', x: 90, y: 30, input: [64, 64, 64, 255] },
  { name: 'gray128', x: 150, y: 30, input: [128, 128, 128, 255] },
  { name: 'rust', x: 210, y: 30, input: [200, 120, 60, 255] },
  { name: 'white', x: 270, y: 30, input: [255, 255, 255, 255] },
] as const;

// Exact centre pixels at the starting Gamma (1.4), from the probe.
const AT_DEFAULT: Record<string, readonly number[]> = {
  black: [0, 0, 0, 255],
  gray64: [95, 95, 95, 255],
  gray128: [156, 156, 156, 255],
  rust: [214, 149, 91, 255],
  white: [255, 255, 255, 255],
};

// Exact centre pixels at Gamma 2.2, from the probe.
const AT_CUSTOM: Record<string, readonly number[]> = {
  black: [0, 0, 0, 255],
  gray64: [136, 136, 136, 255],
  gray128: [186, 186, 186, 255],
  rust: [228, 181, 132, 255],
  white: [255, 255, 255, 255],
};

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

async function applyGamma(page: Page) {
  const filename = 'swatches-gamma.png';
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('gamma-correction landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/gamma-correction/');
});

test('gamma-correction fixture runs through the real controls: exact pixels at default and at gamma 2.2', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/gamma-correction/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  // Choosing the file opens the workspace stage, revealing the secondary Gamma field that is
  // hidden on the landing stage; the first run below is at its starting value.
  const gamma = page.locator('[name="gamma"]');
  await expect(gamma).toBeVisible();
  await expect(gamma).toHaveValue('1.4');

  // Default run: no control is touched, so Gamma 1.4 applies.
  const atDefault = await applyGamma(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('swatches-gamma.png (300 × 60).');
  await expect(sharp(atDefault).metadata()).resolves.toMatchObject({ format: 'png', width: 300, height: 60 });
  for (const centre of CENTRES) {
    expect(await pixel(atDefault, centre.x, centre.y), centre.name).toEqual([...AT_DEFAULT[centre.name]]);
  }

  // Custom run: set Gamma to 2.2 now that the stage is open, then run again.
  await gamma.fill('2.2');
  await expect(gamma).toHaveValue('2.2');

  const atCustom = await applyGamma(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('swatches-gamma.png (300 × 60).');
  await expect(sharp(atCustom).metadata()).resolves.toMatchObject({ format: 'png', width: 300, height: 60 });
  for (const centre of CENTRES) {
    expect(await pixel(atCustom, centre.x, centre.y), centre.name).toEqual([...AT_CUSTOM[centre.name]]);
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('gamma-correction refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not corrected.
  await page.goto('/image-tools/gamma-correction/');
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/gamma-correction/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/gamma-correction/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image first.');
});

test('gamma-correction landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/gamma-correction/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for gamma-correction stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/gamma-correction/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gam-section')).toHaveCount(0);
});
