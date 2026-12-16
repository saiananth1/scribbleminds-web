import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-built by .scratch/tga-to-gif-probe/probe.mjs):
// rgba.tga — 64 × 32 px, 32-bit, descriptor 0x08 (bottom-origin, 8 alpha bits), 8,210 bytes
// (18 header + 64×32×4 pixel bytes, no footer, so it passes the strict header/size
// recognition in image-codecs.ts identifyTga). Displayed: top-left quarter opaque
// 220, 36, 34; top-right quarter fully transparent (0, 0, 0, 0); bottom-left quarter
// 32, 120, 208; bottom-right quarter 24, 190, 96 at alpha 128.
// rgba.gif beside it is the code-equivalent Node probe output (repo
// @imagemagick/magick-wasm x86 build, following image-codecs.ts: frameCount 1,
// auto-orient, sRGB handling, strip, depth 8, no GIF prepareOutput branch):
// GIF89a, 191 bytes, 64 × 32 px, one frame, 4-entry global colour table (LSD
// packed byte 0xf1 at offset 10), transparent index 0 in the graphics control
// extension. Decoded pixels: opaque quarters unchanged; transparent quarter
// 0, 0, 0, 0; alpha-128 quadrant 24, 190, 96, 255 (snapped opaque, colour kept).
// Width 32 (height blank) gave 32 × 16 px, 238 bytes in the same probe, with
// interior pixels (4,4)=220,36,34,255 (20,4)=0,0,0,0 (24,12)=24,190,96,255.
//
// origin-bottom.tga / origin-top.tga — the same 8 × 4 px 24-bit picture
// (114 bytes each: 18 + 8×4×3) saved with descriptor 0x00 (rows stored
// bottom-first) and 0x20 (top-to-bottom bit set). The probe converted both to
// byte-identical 101-byte GIFs, and a 0x30 top-right variant matched too.
//
// Alpha sweep probed separately (15 × 1 px, alpha 0..255 in steps): alpha below
// 128 stores transparent, 128 and above opaque — the landing quotes only the
// probed half-alpha quadrant plus this threshold.
//
// Engine note: decoding/encoding here is the MagickWASM worker in image-codecs.ts,
// not any native TGA support (browsers have none), so the conversion result does
// not depend on browser image support. The desktop-chromium project therefore
// asserts byte length and byte equality with the probe GIF strictly. Other
// projects assert header, format, dimensions and pixels, but not the exact
// encoded byte count (recorded in the probe log as the one quantity not proven
// identical across runtimes), so Chromium assertions are never weakened.
const publishedTga = fileURLToPath(new URL('./fixtures/examples/tga-to-gif/rgba.tga', import.meta.url));
const publishedGif = fileURLToPath(new URL('./fixtures/examples/tga-to-gif/rgba.gif', import.meta.url));
const originBottom = fileURLToPath(new URL('./fixtures/examples/tga-to-gif/origin-bottom.tga', import.meta.url));
const originTop = fileURLToPath(new URL('./fixtures/examples/tga-to-gif/origin-top.tga', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Minimal decoder for the hand-built uncompressed fixtures only: reads the
// 18-byte header, then BGRA/BGR rows honouring the top-origin descriptor bit.
function tgaPixel(bytes: Buffer, x: number, y: number) {
  const width = bytes.readUInt16LE(12);
  const height = bytes.readUInt16LE(14);
  const depth = bytes[16];
  const topOrigin = (bytes[17] & 0x20) !== 0;
  const storedRow = topOrigin ? y : height - 1 - y;
  const offset = 18 + bytes[0] + (storedRow * width + x) * (depth / 8);
  const [b, g, r, a] = bytes.subarray(offset, offset + (depth / 8));
  return [r, g, b, depth === 32 ? a : 255];
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the
// run button carries data-run and the label "Convert TGA to GIF"; [data-wb-run] is the
// WorkbenchWorkflow selector and does not exist on this page. The locator therefore
// accepts either attribute, leading with [data-wb-run] as requested.
function runButton(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

async function convert(page: Page, filename: string) {
  await runButton(page).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('tga-to-gif landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/tga-to-gif/');
});

test('tga-to-gif test fixture runs through the real controls: GIF89a header, dimensions, transparent and snapped-alpha pixels, origin pair, width fit', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/tga-to-gif/');
  await page.locator('input[type=file]').setInputFiles(publishedTga);

  // Defaults (both size fields blank): bottom-first storage shown upright,
  // transparent quarter stays transparent, half-alpha quadrant opaque.
  const full = await convert(page, 'rgba.gif');
  expect(full.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  if (isChromium) {
    // Strict on Chromium only (see engine note above): exact probe bytes.
    expect(full.length).toBe(191);
    expect(full.equals(await readFile(publishedGif))).toBe(true);
  }
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'gif', width: 64, height: 32, pages: 1, hasAlpha: true });
  expect(await pixel(full, 8, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 40, 8)).toEqual([0, 0, 0, 0]);
  expect(await pixel(full, 8, 24)).toEqual([32, 120, 208, 255]);
  expect(await pixel(full, 48, 24)).toEqual([24, 190, 96, 255]);

  // Width only: fits proportionally to 32 × 16 px, interior pixel zones intact.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'rgba.gif');
  expect(fitted.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  if (isChromium) expect(fitted.length).toBe(238);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'gif', width: 32, height: 16, pages: 1 });
  expect(await pixel(fitted, 4, 4)).toEqual([220, 36, 34, 255]);
  expect(await pixel(fitted, 20, 4)).toEqual([0, 0, 0, 0]);
  expect(await pixel(fitted, 24, 12)).toEqual([24, 190, 96, 255]);

  // Origin case: the same 8 × 4 picture stored bottom-first (0x00) and
  // top-first (0x20) must display identically — top row red at (0,0),
  // bottom row ochre at (0,3) — and encode to the same bytes in this engine.
  await page.goto('/image-tools/tga-to-gif/');
  await page.locator('input[type=file]').setInputFiles(originBottom);
  const fromBottom = await convert(page, 'origin-bottom.gif');
  expect(fromBottom.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  await expect(sharp(fromBottom).metadata()).resolves.toMatchObject({ format: 'gif', width: 8, height: 4, pages: 1 });
  expect(await pixel(fromBottom, 0, 0)).toEqual([255, 0, 0, 255]);
  expect(await pixel(fromBottom, 0, 3)).toEqual([200, 180, 20, 255]);
  expect(await pixel(fromBottom, 5, 2)).toEqual([0, 128, 0, 255]);

  await page.locator('input[type=file]').setInputFiles(originTop);
  const fromTop = await convert(page, 'origin-top.gif');
  expect(fromTop.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  await expect(sharp(fromTop).metadata()).resolves.toMatchObject({ format: 'gif', width: 8, height: 4, pages: 1 });
  expect(await pixel(fromTop, 0, 0)).toEqual([255, 0, 0, 255]);
  expect(await pixel(fromTop, 0, 3)).toEqual([200, 180, 20, 255]);
  expect(await pixel(fromTop, 5, 2)).toEqual([0, 128, 0, 255]);
  expect(fromTop.equals(fromBottom)).toBe(true);
});

test('tga-to-gif refusals: non-TGA bytes and a footerless RLE TGA are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Bytes that are not a recognised TGA are refused as unreadable, not converted.
  await page.goto('/image-tools/tga-to-gif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.tga', mimeType: 'image/x-tga', buffer: Buffer.from('not a tga file at all......') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.gif/ })).toHaveCount(0);

  // A run-length encoded type-10 TGA without the footer signature fails the
  // strict header recognition (type must be 2) while still looking TGA-like,
  // so it gets the compression/depth refusal instead of the generic one.
  // The decoder alone would read these packets; the tool never hands it the file.
  const rle = Buffer.alloc(18 + 8);
  rle[2] = 10; // RLE true-colour
  rle.writeUInt16LE(8, 12);
  rle.writeUInt16LE(2, 14);
  rle[16] = 24;
  rle.set([0x87, 0, 0, 255], 18); // run of 8 red (BGR) — first stored row
  rle.set([0x87, 255, 0, 0], 22); // run of 8 blue (BGR) — second stored row
  await page.goto('/image-tools/tga-to-gif/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'packed.tga',
    mimeType: 'image/x-tga',
    buffer: rle,
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This TGA file uses compression or a pixel depth this tool cannot read. Re-save it as an uncompressed 24-bit or 32-bit TGA and try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.gif/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run
  // button sits inside the generic workspace, which stays hidden until a file is
  // chosen, so the workflow's minimum-files guard is UI-unreachable here and no
  // live no-file assertion is made (the landing quotes only reachable refusals).
  await page.goto('/app/tga-to-gif/');
  await expect(runButton(page)).toBeHidden();
});

test('tga-to-gif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/tga-to-gif/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for tga-to-gif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/tga-to-gif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.tg-steps')).toHaveCount(0);
});
