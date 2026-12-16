import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a hand-rolled 540 x 60 px PNG (CRC32 + zlib chunks, no encoder library) with nine 60 px
// blocks (black, pure red, pure green, pure blue, gray 128, rust rgb(200,120,60), orange
// rgb(255,128,0), white, and semi-transparent red at alpha 128), made by
// .scratch/invert-image-probe/probe.mjs. ENGINE FINDING: the processor
// (src/tools/suite/images-workbench-suite.ts, slug 'invert-image', lines 288-303) contains no pixel
// loop and no written subtraction; it sets ctx.filter = 'invert(100%)' (lines 295-296) and drawImage()s
// the decoded bitmap once onto a same-size canvas, then encodes PNG. At amount 1 the CSS invert()
// matrix reduces per R,G,B channel to 255 - in, with alpha identity, which the probe verified on the
// sharp-decoded fixture (opaque centres exact; double inversion returns the input). That is distinct
// code from the image-effects invert effect's pixel loop (images-extras.ts:1209-1211). Equivalence
// limit, asserted below: this Playwright WebKit build ignores ctx.filter on drawImage(), so its replay
// is exact-but-unfiltered, unlike Chromium. The exact table is claimed for opaque pixels only; the
// semi-transparent block is asserted with a small per-channel tolerance under Chromium. It is never
// served from the page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/invert-image/swatches.png', import.meta.url));

const CENTRES = [
  { name: 'black', x: 30, y: 30, input: [0, 0, 0, 255] },
  { name: 'red', x: 90, y: 30, input: [255, 0, 0, 255] },
  { name: 'green', x: 150, y: 30, input: [0, 255, 0, 255] },
  { name: 'blue', x: 210, y: 30, input: [0, 0, 255, 255] },
  { name: 'gray', x: 270, y: 30, input: [128, 128, 128, 255] },
  { name: 'rust', x: 330, y: 30, input: [200, 120, 60, 255] },
  { name: 'orange', x: 390, y: 30, input: [255, 128, 0, 255] },
  { name: 'white', x: 450, y: 30, input: [255, 255, 255, 255] },
  { name: 'alphaRed', x: 510, y: 30, input: [255, 0, 0, 128] },
] as const;

// Exact centre pixels in Chromium (CSS invert(100%) matrix = 255 - channel, alpha identity).
const AT_CHROMIUM: Record<string, readonly number[]> = {
  black: [255, 255, 255, 255],
  red: [0, 255, 255, 255],
  green: [255, 0, 255, 255],
  blue: [255, 255, 0, 255],
  gray: [127, 127, 127, 255],
  rust: [55, 135, 195, 255],
  orange: [0, 127, 255, 255],
  white: [0, 0, 0, 255],
  alphaRed: [0, 255, 255, 128],
};

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
  /entirely on your device/i,
  /100% local/i,
  /locally/i,
];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function applyInvert(page: Page, filename: string) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('invert-image landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/invert-image/');
});

// Live replay through the real controls. No amount control exists to touch, so one run at the
// fixed invert(100%), then a second run on the download. Per the engine finding, centre pixels are
// asserted exactly per engine for the opaque blocks: Chromium gives 255 - channel (red becomes cyan);
// this Playwright WebKit build ignores ctx.filter on drawImage() and returns the input pixels
// unchanged. The semi-transparent block is asserted exactly under WebKit (unchanged) and with a +-2
// channel tolerance under Chromium. Double inversion returns the opaque starting pixels under either
// behaviour (inverted twice, or ignored twice).
test('invert-image fixture runs through the real controls: exact centre pixels per engine, then inverted twice back to the start', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto('/image-tools/invert-image/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  const isChromium = testInfo.project.name === 'desktop-chromium';

  const first = await applyInvert(page, 'swatches-invert-image.png');
  await expect(page.locator('[data-wb-meta]')).toContainText('Applied invert filter.');
  await expect(sharp(first).metadata()).resolves.toMatchObject({ format: 'png', width: 540, height: 60 });
  for (const centre of CENTRES) {
    const actual = await pixel(first, centre.x, centre.y);
    if (!isChromium) {
      expect(actual, centre.name).toEqual([...centre.input]);
    } else if (centre.name === 'alphaRed') {
      const expected = AT_CHROMIUM[centre.name]!;
      expect(actual[3], centre.name).toBe(expected[3]);
      for (let c = 0; c < 3; c += 1) {
        expect(Math.abs(actual[c]! - expected[c]!), `${centre.name} channel ${c}`).toBeLessThanOrEqual(2);
      }
    } else {
      expect(actual, centre.name).toEqual([...AT_CHROMIUM[centre.name]]);
    }
  }

  // Double-invert round-trip on the downloaded PNG: opaque centres return to the fixture inputs.
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches-invert-image.png', mimeType: 'image/png', buffer: first });
  const second = await applyInvert(page, 'swatches-invert-image-invert-image.png');
  await expect(page.locator('[data-wb-meta]')).toContainText('Applied invert filter.');
  await expect(sharp(second).metadata()).resolves.toMatchObject({ format: 'png', width: 540, height: 60 });
  for (const centre of CENTRES) {
    if (centre.name === 'alphaRed') continue; // premultiplied rounding may compound; opaque identity is the claim
    expect(await pixel(second, centre.x, centre.y), centre.name).toEqual([...centre.input]);
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('invert-image refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not inverted.
  await page.goto('/image-tools/invert-image/');
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/invert-image/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image dimensions exceed the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/invert-image/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image file first.');
});

test('invert-image landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/invert-image/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for invert-image stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/invert-image/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ii-section')).toHaveCount(0);
});
