import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (starting bytes copied from tests/fixtures/examples/gif-to-avif/; the probe outputs
// beside them are code-equivalent Node Magick WASM x86 outputs mirroring image-codecs.ts):
// static.gif — 170 bytes, GIF89a, 64 × 32 px, 1 frame: left half opaque 220, 36, 34; top-right
//   quarter transparent (single transparent palette index); bottom-right quarter opaque 32, 120, 208.
// animated.gif — 261 bytes, GIF89a, 64 × 32 px, 2 frames (100 ms): frame 1 identical zones to
//   static.gif; frame 2 solid opaque 36, 180, 90 green everywhere.
// static.jpg / animated.jpg — published probe outputs: both 340 bytes, JPEG SOI FF D8 FF, SOF0
//   baseline, sampling 0x11 on all components, 64 × 32 px, no alpha, byte-identical to each other
//   (first frame only). Probe pixels at default quality 92 (quality ?? 92, alpha removed over
//   white): (8,16) 220, 36, 34; (48,24) 32, 120, 209; transparent quarter centre (40,8) exactly
//   255, 255, 255; deviation vs the white-flattened source max 1 per channel (mean 0.083).
//   Quality 100 probe: 345 bytes, same centres/max. Quality 75 probe: 310 bytes, centres within
//   2, whole-picture max deviation 64 (mean 1.537). Width 32: 32 × 16 px, 391 bytes.
//
// Engine note: decoding/encoding here is the MagickWASM worker in image-codecs.ts, not native
// browser GIF/JPEG handling, so native format support does not gate the conversion result.
// Browser assertions check SOI bytes, dimensions, the exact white-flattened centre and opaque
// pixels within the probe-measured tolerance, plus a broad byte range — not byte identity with
// the Node probe outputs, which is not claimed across wasm runtimes.
const staticGifPath = fileURLToPath(new URL('./fixtures/examples/gif-to-jpg/static.gif', import.meta.url));
const animatedGifPath = fileURLToPath(new URL('./fixtures/examples/gif-to-jpg/animated.gif', import.meta.url));
const staticJpgPath = fileURLToPath(new URL('./fixtures/examples/gif-to-jpg/static.jpg', import.meta.url));
const animatedJpgPath = fileURLToPath(new URL('./fixtures/examples/gif-to-jpg/animated.jpg', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

async function pixel(buffer: Buffer, x: number, y: number, page = 0) {
  const { data, info } = await sharp(buffer, { page }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Lossy JPEG decode: opaque channels may move by the probe-measured amount (max 1 at centres at
// quality 92; tolerance 6 allows encoder/runtime variation). JPG has no alpha, so only RGB is
// compared; the white-flattened centre is asserted exactly (large flat block, probe-exact).
function expectRgbClose(actual: readonly number[], expected: readonly number[], tolerance = 6) {
  for (let channel = 0; channel < 3; channel += 1) {
    expect(Math.abs(actual[channel] - expected[channel]), `channel ${channel}`).toBeLessThanOrEqual(tolerance);
  }
}

function expectWhite(actual: readonly number[]) {
  expect(actual.slice(0, 3)).toEqual([255, 255, 255]);
}

function expectJpegSoi(buffer: Buffer) {
  expect(buffer[0]).toBe(0xff);
  expect(buffer[1]).toBe(0xd8);
  expect(buffer[2]).toBe(0xff);
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert GIF to JPG"; [data-wb-run] is the WorkbenchWorkflow
// selector and does not exist on this page. The locator therefore accepts either attribute,
// leading with [data-wb-run] as requested.
function runButton(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

async function convert(page: Page, filename: string) {
  await runButton(page).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 180_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('gif-to-jpg landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/gif-to-jpg/');
});

test('gif-to-jpg test fixture runs through the real controls: JPEG SOI, dimensions and pixels in tolerance, white-flattened centre exact, width fit', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/gif-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(staticGifPath);

  // Defaults (both size fields blank, quality 92): JPEG signature, same dimensions, no alpha,
  // frame pixels within the probe-measured tolerance, transparent quarter exactly white.
  const full = await convert(page, 'static.jpg');
  expectJpegSoi(full);
  expect(full.length).toBeGreaterThanOrEqual(200); // broad range only; no browser byte-identity claim
  expect(full.length).toBeLessThanOrEqual(600);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false, channels: 3 });
  expectRgbClose(await pixel(full, 8, 16), [220, 36, 34]);
  expectRgbClose(await pixel(full, 48, 24), [32, 120, 208]);
  expectWhite(await pixel(full, 40, 8));

  // Width only: fits proportionally to 32 × 16 px, pixel zones intact, white centre exact.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'static.jpg');
  expectJpegSoi(fitted);
  expect(fitted.length).toBeGreaterThanOrEqual(200);
  expect(fitted.length).toBeLessThanOrEqual(700);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 32, height: 16, hasAlpha: false, channels: 3 });
  expectRgbClose(await pixel(fitted, 4, 8), [220, 36, 34]);
  expectRgbClose(await pixel(fitted, 24, 12), [32, 120, 208]);
  expectWhite(await pixel(fitted, 20, 4));
});

test('gif-to-jpg animated fixture: only the first frame is exported, as a still JPEG with no second-frame green', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/gif-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(animatedGifPath);

  const out = await convert(page, 'animated.jpg');
  // Still image, not a sequence: JPEG SOI bytes, one 64 × 32 frame, no alpha channel.
  expectJpegSoi(out);
  expect(out.length).toBeGreaterThanOrEqual(200);
  expect(out.length).toBeLessThanOrEqual(600);
  await expect(sharp(out).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false, channels: 3 });

  // Frame 1 survives: red left half, blue bottom-right, transparent top-right flattened white.
  expectRgbClose(await pixel(out, 8, 16), [220, 36, 34]);
  expectRgbClose(await pixel(out, 48, 24), [32, 120, 208]);
  expectWhite(await pixel(out, 40, 8));

  // Frame 2 (solid 36, 180, 90 green) does not: every sampled point is far from that green
  // (probe minimum summed-channel distance 183; assertion threshold 60).
  for (const [x, y] of [[8, 16], [40, 8], [48, 24], [0, 0], [63, 31]]) {
    const [r, g, b] = await pixel(out, x, y);
    expect(Math.abs(r - 36) + Math.abs(g - 180) + Math.abs(b - 90), `green distance at ${x},${y}`).toBeGreaterThan(60);
  }
});

test('gif-to-jpg refusals: non-GIF bytes named .gif are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Bytes without a GIF89a/GIF87a signature are refused as unreadable, not converted.
  await page.goto('/image-tools/gif-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.gif', mimeType: 'image/gif', buffer: Buffer.from('not a gif') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.jpg/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run button sits
  // inside the generic workspace, which stays hidden until a file is chosen, so the workflow's
  // minimum-files guard is UI-unreachable here and no live no-file assertion is made (the landing
  // quotes only reachable refusals).
  await page.goto('/app/gif-to-jpg/');
  await expect(runButton(page)).toBeHidden();
});

test('gif-to-jpg landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/gif-to-jpg/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for gif-to-jpg stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/gif-to-jpg/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gj-steps')).toHaveCount(0);
});
