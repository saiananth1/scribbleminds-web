import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 300 x 60 px PNG with five opaque 60 px blocks (red, green, blue, yellow, grey 128),
// made by .scratch/image-color-blindness-probe/probe.mjs, which applies the CB_MATRICES from
// src/tools/suite/images-extras.ts verbatim through a Uint8ClampedArray (the same assignment the
// browser processor makes, ties-to-even included). It is never served from the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/image-color-blindness/swatches.png', import.meta.url));

const CENTRES = [
  { name: 'red', x: 30, y: 30, input: [255, 0, 0, 255] },
  { name: 'green', x: 90, y: 30, input: [0, 255, 0, 255] },
  { name: 'blue', x: 150, y: 30, input: [0, 0, 255, 255] },
  { name: 'yellow', x: 210, y: 30, input: [255, 255, 0, 255] },
  { name: 'grey', x: 270, y: 30, input: [128, 128, 128, 255] },
] as const;

// Exact simulated centre pixels per type, from the probe (code matrices, verbatim).
const EXPECTED: Record<string, readonly (readonly number[])[]> = {
  protanopia: [[145, 142, 0, 255], [110, 113, 62, 255], [0, 0, 193, 255], [255, 255, 62, 255], [128, 128, 128, 255]],
  deuteranopia: [[159, 178, 0, 255], [96, 76, 76, 255], [0, 0, 178, 255], [255, 255, 76, 255], [128, 128, 128, 255]],
  tritanopia: [[242, 0, 0, 255], [13, 110, 121, 255], [0, 145, 134, 255], [255, 110, 121, 255], [128, 128, 128, 255]],
  achromatopsia: [[76, 76, 76, 255], [150, 150, 150, 255], [29, 29, 29, 255], [226, 226, 226, 255], [128, 128, 128, 255]],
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

test('image-color-blindness landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/image-color-blindness/');
});

test('image-color-blindness fixture runs through the real controls: exact simulated pixels per type', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/image-color-blindness/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  const typeSelect = page.getByRole('combobox', { name: 'Type', exact: true });
  await expect(typeSelect).toHaveValue('deuteranopia');

  // Default run: Type starts at deuteranopia, so no select is touched for the first download.
  for (const type of ['deuteranopia', 'protanopia', 'tritanopia', 'achromatopsia']) {
    if (type !== 'deuteranopia') {
      await typeSelect.selectOption(type);
    }
    const out = await simulate(page, type);
    await expect(page.locator('[data-wb-meta]')).toContainText(`swatches-${type}.png (300 × 60).`);
    await expect(sharp(out).metadata()).resolves.toMatchObject({ format: 'png', width: 300, height: 60 });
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
test('image-color-blindness refuses a bad file and an over-cap image, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not simulated.
  await page.goto('/image-tools/image-color-blindness/');
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/image-color-blindness/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('image-color-blindness landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/image-color-blindness/');
    await expectPublicGuide(page);
    await expect(page.locator('section[aria-labelledby="chart-steps"] .icb-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for image-color-blindness stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/image-color-blindness/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.icb-section')).toHaveCount(0);
});
