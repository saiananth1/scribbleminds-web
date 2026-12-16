import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 540 x 60 px PNG with nine 60 px blocks (black, pure red, pure green,
// pure blue, gray 128, rust rgb(200,120,60), orange rgb(255,128,0), white, and semi-transparent
// red at alpha 128), made by .scratch/hue-shift-probe/probe.mjs. The processor
// (src/tools/suite/images-extras.ts, slug 'hue-shift') contains no matrix and no per-pixel loop:
// it rounds Degrees, sets ctx.filter = `hue-rotate(${deg}deg)` and drawImage()s the decoded
// bitmap onto a same-size canvas, then encodes PNG. The probe replicates the documented CSS
// hueRotate matrix on straight RGBA with alpha passed through and asserts hand-derived
// expectations (26 cases in tests/fixtures/examples/hue-shift/cases.json), including the
// matrix-not-HSL fingerprints: red at +180 is rgb(0,109,109), not HSL cyan rgb(0,255,255), and
// red at +90 is rgb(0,91,0), not HSL chartreuse rgb(128,255,0). Equivalence limit, asserted
// below: this Playwright WebKit build ignores ctx.filter on drawImage(), so its replay is
// exact-but-unfiltered, unlike Chromium. The exact table is claimed for opaque pixels only; the
// semi-transparent block is asserted with a +-2 channel tolerance under Chromium. The fixture is
// never served from the page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/hue-shift/swatches.png', import.meta.url));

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

// Exact centre pixels in Chromium at Degrees 180 (CSS hueRotate matrix, from the probe).
const AT_180_CHROMIUM: Record<string, readonly number[]> = {
  black: [0, 0, 0, 255],
  red: [0, 109, 109, 255],
  green: [255, 110, 255, 255],
  blue: [37, 37, 0, 255],
  gray: [128, 128, 128, 255],
  rust: [65, 145, 205, 255],
  orange: [37, 164, 255, 255],
  white: [255, 255, 255, 255],
  alphaRed: [0, 109, 109, 128],
};

// Exact primary centre pixels in Chromium at Degrees -90 (from the probe).
const AT_NEG_90_CHROMIUM: Record<string, readonly number[]> = {
  red: [109, 18, 255, 255],
  green: [255, 147, 0, 255],
  blue: [0, 91, 0, 255],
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

async function applyHueShift(page: Page, filename: string) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('hue-shift landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/hue-shift/');
});

// Live replay through the real controls. Per the probe, centre pixels are asserted exactly per
// engine at Degrees 180, then at Degrees -90: Chromium gives the CSS-matrix values (red becomes
// rgb(0,109,109) at 180, not HSL cyan); this Playwright WebKit build ignores ctx.filter on
// drawImage() and returns the input pixels unchanged. The semi-transparent block is asserted
// exactly under WebKit (unchanged) and with a +-2 channel tolerance under Chromium.
test('hue-shift fixture runs through the real controls: exact centre pixels per engine at 180 and -90', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto('/image-tools/hue-shift/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  const degrees = page.getByRole('spinbutton', { name: 'Degrees', exact: true });
  await expect(degrees).toBeVisible();
  await expect(degrees).toHaveValue('90');

  const isChromium = testInfo.project.name === 'desktop-chromium';

  await degrees.fill('180');
  await expect(degrees).toHaveValue('180');
  const at180 = await applyHueShift(page, 'swatches-hue180.png');
  await expect(page.locator('[data-wb-meta]')).toContainText('swatches-hue180.png (540 × 60).');
  await expect(sharp(at180).metadata()).resolves.toMatchObject({ format: 'png', width: 540, height: 60 });
  for (const centre of CENTRES) {
    const actual = await pixel(at180, centre.x, centre.y);
    if (!isChromium) {
      expect(actual, centre.name).toEqual([...centre.input]);
    } else if (centre.name === 'alphaRed') {
      const expected = AT_180_CHROMIUM[centre.name]!;
      expect(actual[3], centre.name).toBe(expected[3]);
      for (let c = 0; c < 3; c += 1) {
        expect(Math.abs(actual[c]! - expected[c]!), `${centre.name} channel ${c}`).toBeLessThanOrEqual(2);
      }
    } else {
      expect(actual, centre.name).toEqual([...AT_180_CHROMIUM[centre.name]]);
    }
  }

  await degrees.fill('-90');
  await expect(degrees).toHaveValue('-90');
  const atNeg90 = await applyHueShift(page, 'swatches-hue-90.png');
  await expect(page.locator('[data-wb-meta]')).toContainText('swatches-hue-90.png (540 × 60).');
  await expect(sharp(atNeg90).metadata()).resolves.toMatchObject({ format: 'png', width: 540, height: 60 });
  for (const centre of CENTRES) {
    if (centre.name !== 'red' && centre.name !== 'green' && centre.name !== 'blue') continue;
    const expected = isChromium ? [...AT_NEG_90_CHROMIUM[centre.name]] : [...centre.input];
    expect(await pixel(atNeg90, centre.x, centre.y), centre.name).toEqual(expected);
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('hue-shift refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(120_000);

  // A non-image named .png is refused by the decoder, not shifted.
  await page.goto('/image-tools/hue-shift/');
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/hue-shift/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/hue-shift/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image first.');
});

test('hue-shift landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/hue-shift/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for hue-shift stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/hue-shift/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hs-section')).toHaveCount(0);
});
