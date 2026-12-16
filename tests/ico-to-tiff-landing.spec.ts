import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture (tests/fixtures/examples/ico-to-tiff/multi.ico, 515 bytes, hand-built by
// .scratch/ico-to-tiff-probe/probe.mjs): ICONDIR reserved 0, type 1, count 3, then three
// 32-bit PNG entries in directory order — 16x16 solid magenta (232, 0, 196, 255; 108 B at
// offset 54), 48x48 four 12 px bands (206 B at offset 162: opaque red 198, 32, 28, 255,
// opaque blue 28, 74, 208, 255, half-transparent green 32, 176, 84, 128, transparent
// 0, 0, 0, 0) and 32x32 solid yellow (244, 198, 8, 255; 147 B at offset 368).
// The probe mirrors src/tools/image/image-codecs.ts with the repo Magick WASM x86 build
// (identify: ICONDIR type 1; largestIcoEntry by directory width*height area, 0 meaning 256,
// earliest winning a tie; readImages frameCount 1 with frameIndex set to that entry,
// auto-orient, ICC-to-sRGB, strip, depth 8; fit-inside Lanczos resize; prepareOutput for
// tiff sets CompressionMethod.Zip only): blank size -> 48x48 TIFF, 478 bytes, one page,
// strip 95 bytes; Width 24 -> 24x24 TIFF, 480 bytes. Reversing the entry order (reversed
// list, largest first, largest last) and a single-entry file all
// decode the same 48x48 bands; two equal-area 32x32 entries keep the earliest listed.
// Probe TIFF tags: Compression 8 (ZIP/Deflate), Predictor 2, BitsPerSample 8/8/8/8,
// SamplesPerPixel 4, Photometric 2 (RGB), ExtraSamples 2 (unassociated alpha).
// A separate probe entry with no alpha channel wrote 3 samples and no ExtraSamples tag.
//
// Browser-equality note: the Node probe does not by itself prove the in-browser Worker
// writes byte-identical output, so no stored expected TIFF is compared byte-for-byte.
// The desktop-chromium project asserts byte length strictly (478 / 480, the same
// Chromium-strict treatment of encoded length as avif-to-tiff-landing.spec.ts); every
// project asserts TIFF header, directory tags, format, dimensions and exact pixels.
// Decoding/encoding here is the Magick WASM worker (image-worker.ts), not a native
// browser ICO decoder, createImageBitmap or canvas, so native ICO support differences
// between Chromium and WebKit should not change the decoded entry.
const fixtureIco = fileURLToPath(new URL('./fixtures/examples/ico-to-tiff/multi.ico', import.meta.url));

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

// Minimal TIFF IFD reader (little- or big-endian) for the tags this conversion writes.
function tiffTags(bytes: Buffer) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  const readShort = (at: number) => view.getUint16(at, le);
  const readLong = (at: number) => view.getUint32(at, le);
  const tags = new Map<number, number[]>();
  let pages = 0;
  let next = readLong(4);
  while (next >= 8 && next + 2 <= bytes.length && pages < 10) {
    const count = readShort(next);
    pages += 1;
    for (let entry = next + 2; entry < next + 2 + count * 12; entry += 12) {
      const tag = readShort(entry);
      const type = readShort(entry + 2);
      const total = readLong(entry + 4);
      const values: number[] = [];
      if (type === 3) {
        if (total <= 2) values.push(...[readShort(entry + 8), readShort(entry + 10)].slice(0, total));
        else {
          const at = readLong(entry + 8);
          for (let i = 0; i < total; i += 1) values.push(readShort(at + i * 2));
        }
      } else if (type === 4 && total === 1) values.push(readLong(entry + 8));
      else if (type === 1 && total === 1) values.push(view.getUint8(entry + 8));
      if (values.length) tags.set(tag, values);
    }
    next = readLong(next + 2 + count * 12);
    if (next === 0) break;
  }
  return { pages, tags };
}

// ICONDIR + directory reader: returns header fields and one record per entry, with the
// entry's image bytes sliced out at its recorded offset/length for PNG checks.
function parseIco(bytes: Buffer) {
  const reserved = bytes.readUInt16LE(0);
  const type = bytes.readUInt16LE(2);
  const count = bytes.readUInt16LE(4);
  const entries = Array.from({ length: count }, (_, index) => {
    const at = 6 + index * 16;
    const size = bytes.readUInt32LE(at + 8);
    const offset = bytes.readUInt32LE(at + 12);
    return {
      widthByte: bytes[at],
      heightByte: bytes[at + 1],
      colorCount: bytes[at + 2],
      planes: bytes.readUInt16LE(at + 4),
      bitCount: bytes.readUInt16LE(at + 6),
      size,
      offset,
      png: bytes.subarray(offset, offset + size),
    };
  });
  // Mirrors largestIcoEntry in image-codecs.ts (0 byte = 256, strictly-greater wins).
  let largest = 0;
  let bestArea = 0;
  entries.forEach((entry, index) => {
    const area = (entry.widthByte || 256) * (entry.heightByte || 256);
    if (area > bestArea) { bestArea = area; largest = index; }
  });
  return { reserved, type, count, entries, largest };
}

// This slug is a BrowserWorkflow tool (workflow 'browser'), so the run button carries
// data-run labelled "Convert ICO to TIFF"; [data-wb-run] is the WorkbenchWorkflow
// selector. The locator therefore accepts either attribute, leading with [data-wb-run].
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

test('ico-to-tiff landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/ico-to-tiff/');
});

test('ico-to-tiff test fixture runs through the real controls: largest entry decoded, TIFF header/tags, dimensions, exact alpha pixels, width fit', async ({ page }, testInfo) => {
  test.setTimeout(330_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/ico-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixtureIco);

  // Defaults (both size fields blank): the middle 48x48 entry is decoded — not the first
  // 16x16 magenta entry and not the last 32x32 yellow one — as one ZIP-compressed RGBA page.
  const full = await convert(page, 'multi.tiff');
  // TIFF header: "II" + 42 (little-endian) or "MM" + 42 (big-endian).
  expect(['II', 'MM']).toContain(full.subarray(0, 2).toString('ascii'));
  expect(full.readUInt16LE(2) === 42 || full.readUInt16BE(2) === 42).toBe(true);
  if (isChromium) {
    // Strict on Chromium only (see browser-equality note above): exact probe byte length.
    expect(full.length).toBe(478);
    expect(full.length).not.toBe(515); // the ICO container itself is not passed through
  }
  const fullSurvey = tiffTags(full);
  expect(fullSurvey.pages).toBe(1);
  expect(fullSurvey.tags.get(256)).toEqual([48]); // ImageWidth: the largest entry, not 16 or 32
  expect(fullSurvey.tags.get(257)).toEqual([48]); // ImageLength
  expect(fullSurvey.tags.get(258)).toEqual([8, 8, 8, 8]); // BitsPerSample
  expect(fullSurvey.tags.get(259)).toEqual([8]); // Compression: ZIP/Deflate
  expect(fullSurvey.tags.get(262)).toEqual([2]); // Photometric: RGB
  expect(fullSurvey.tags.get(277)).toEqual([4]); // SamplesPerPixel
  expect(fullSurvey.tags.get(279)).toEqual([95]); // StripByteCounts: the one compressed strip
  expect(fullSurvey.tags.get(317)).toEqual([2]); // Predictor
  expect(fullSurvey.tags.get(338)).toEqual([2]); // ExtraSamples: unassociated alpha
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'tiff', width: 48, height: 48, pages: 1, hasAlpha: true });
  expect(await pixel(full, 6, 24)).toEqual([198, 32, 28, 255]);
  expect(await pixel(full, 18, 24)).toEqual([28, 74, 208, 255]);
  expect(await pixel(full, 30, 24)).toEqual([32, 176, 84, 128]);
  expect(await pixel(full, 42, 24)).toEqual([0, 0, 0, 0]);
  expect(await pixel(full, 11, 24)).toEqual([198, 32, 28, 255]); // last red column
  expect(await pixel(full, 12, 24)).toEqual([28, 74, 208, 255]); // first blue column
  expect(await pixel(full, 35, 24)).toEqual([32, 176, 84, 128]); // last green column
  expect(await pixel(full, 36, 24)).toEqual([0, 0, 0, 0]); // first transparent column
  expect(await pixel(full, 47, 24)).toEqual([0, 0, 0, 0]); // last column

  // Width only: the decoded largest entry fits proportionally to 24 x 24 px. Interior band
  // samples (alpha included) keep the probe-exact values; the probe's Lanczos edge sample
  // at (3, 12) shifted to 197, 32, 29, so it is not asserted as exact here.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('24');
  const fitted = await convert(page, 'multi.tiff');
  if (isChromium) expect(fitted.length).toBe(480);
  const fittedSurvey = tiffTags(fitted);
  expect(fittedSurvey.pages).toBe(1);
  expect(fittedSurvey.tags.get(256)).toEqual([24]);
  expect(fittedSurvey.tags.get(257)).toEqual([24]);
  expect(fittedSurvey.tags.get(259)).toEqual([8]); // Compression stays ZIP after resize
  expect(fittedSurvey.tags.get(338)).toEqual([2]); // ExtraSamples stays unassociated alpha
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'tiff', width: 24, height: 24, pages: 1, hasAlpha: true });
  expect(await pixel(fitted, 2, 12)).toEqual([198, 32, 28, 255]);
  expect(await pixel(fitted, 9, 12)).toEqual([28, 74, 208, 255]);
  expect(await pixel(fitted, 15, 12)).toEqual([32, 176, 84, 128]);
  expect(await pixel(fitted, 22, 12)).toEqual([0, 0, 0, 0]);
});

test('ico-to-tiff refusals: non-ICO bytes, a PNG renamed to .ico, and a truncated icon are refused with no download', async ({ page }) => {
  test.setTimeout(330_000);
  const invalidMessage = 'This file could not be read as a supported image. Choose a valid file in one of the listed formats.';

  // Plain non-ICO bytes named .ico are refused as unreadable, not converted.
  await page.goto('/image-tools/ico-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.ico', mimeType: 'image/x-icon', buffer: Buffer.from('not an ico') });
  await runButton(page).click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 180_000 });
  await expect(invalidError).toHaveText(invalidMessage);
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // A genuine PNG entry renamed to .ico is not an ICO container: the header check reads
  // reserved/type/count inside the file, so the embedded PNG alone is refused.
  const fixture = await readFile(fixtureIco);
  const pngEntry = fixture.subarray(162, 162 + 206);
  await page.goto('/image-tools/ico-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'renamed.ico', mimeType: 'image/x-icon', buffer: Buffer.from(pngEntry) });
  await runButton(page).click();
  const renamedError = page.getByRole('alert');
  await expect(renamedError).toBeVisible({ timeout: 180_000 });
  await expect(renamedError).toHaveText(invalidMessage);
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // A truncated icon (header and part of the directory, no image bytes) stops at the
  // decoder with the same unreadable-file message and produces no download.
  await page.goto('/image-tools/ico-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'broken.ico',
    mimeType: 'image/x-icon',
    buffer: Buffer.from(fixture.subarray(0, 20)),
  });
  await runButton(page).click();
  const truncatedError = page.getByRole('alert');
  await expect(truncatedError).toBeVisible({ timeout: 180_000 });
  await expect(truncatedError).toHaveText(invalidMessage);
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run
  // button sits inside the generic workspace, which stays hidden until a file is
  // chosen, so the workflow's minimum-files guard is UI-unreachable here and no
  // live no-file assertion is made (the landing quotes only reachable refusals).
  await page.goto('/app/ico-to-tiff/');
  await expect(runButton(page)).toBeHidden();
});

test('ico-to-tiff landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/ico-to-tiff/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for ico-to-tiff stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/ico-to-tiff/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.itf-steps')).toHaveCount(0);
});
