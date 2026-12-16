import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 240 x 60 px PNG with four opaque 60 px blocks (red, green, blue, gray 128),
// made by .scratch/color-blindness-simulator-probe/probe.mjs, which applies the CB_MATRICES from
// src/tools/suite/images-extras.ts verbatim through a Uint8ClampedArray (the same assignment the
// browser processor makes, ties-to-even included). It is never served from the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/color-blindness-simulator/swatches.png', import.meta.url));

const CENTRES = [
  { name: 'red', x: 30, y: 30, input: [255, 0, 0, 255] },
  { name: 'green', x: 90, y: 30, input: [0, 255, 0, 255] },
  { name: 'blue', x: 150, y: 30, input: [0, 0, 255, 255] },
  { name: 'gray', x: 210, y: 30, input: [128, 128, 128, 255] },
] as const;

// Exact simulated centre pixels per type, from the probe (code matrices, verbatim).
const EXPECTED: Record<string, readonly (readonly number[])[]> = {
  protanopia: [[145, 142, 0, 255], [110, 113, 62, 255], [0, 0, 193, 255], [128, 128, 128, 255]],
  deuteranopia: [[159, 178, 0, 255], [96, 76, 76, 255], [0, 0, 178, 255], [128, 128, 128, 255]],
  tritanopia: [[242, 0, 0, 255], [13, 110, 121, 255], [0, 145, 134, 255], [128, 128, 128, 255]],
  achromatopsia: [[76, 76, 76, 255], [150, 150, 150, 255], [29, 29, 29, 255], [128, 128, 128, 255]],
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

async function simulate(page: Page, type: string) {
  const filename = `swatches-${type}.png`;
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('color-blindness-simulator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/color-blindness-simulator/');
});

test('color-blindness-simulator fixture runs through the real controls: exact simulated pixels per type', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/color-blindness-simulator/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  // Default run: Type starts at deuteranopia, so no select is touched for the first download.
  for (const type of ['deuteranopia', 'protanopia', 'tritanopia', 'achromatopsia']) {
    if (type !== 'deuteranopia') {
      await page.locator('[name="type"]').selectOption(type);
    }
    const out = await simulate(page, type);
    await expect(page.locator('[data-wb-meta]')).toContainText(`swatches-${type}.png (240 × 60).`);
    await expect(sharp(out).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 60 });
    const expected = EXPECTED[type];
    for (let i = 0; i < CENTRES.length; i++) {
      expect(await pixel(out, CENTRES[i].x, CENTRES[i].y)).toEqual([...expected[i]]);
    }
  }
});

// Documented in the landing but not exercised here: "Choose an image first." (the run cannot start
// without a chosen file through these controls), "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The two refusals below are
// reachable end-to-end.
test('color-blindness-simulator refuses a bad file and an over-cap image, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not simulated.
  await page.goto('/image-tools/color-blindness-simulator/');
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/color-blindness-simulator/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('color-blindness-simulator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/color-blindness-simulator/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for color-blindness-simulator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/color-blindness-simulator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cb-section')).toHaveCount(0);
});
