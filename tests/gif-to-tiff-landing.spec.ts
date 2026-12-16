import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (tests/fixtures/examples/gif-to-tiff/):
//  - static.gif — 170 bytes, GIF89a, 64 × 32 px, 1 frame (copied from the gif-to-avif starting
//    bytes): left half opaque 220, 36, 34; top-right quarter transparent (single transparent
//    palette index); bottom-right quarter opaque 32, 120, 208.
//  - animated.gif — 261 bytes, GIF89a, 64 × 32 px, 2 frames (100 ms; copied the same way):
//    frame 1 identical zones to static.gif; frame 2 solid opaque 36, 180, 90 green everywhere.
//  - opaque.gif — 147 bytes, GIF89a, 64 × 32 px, 1 frame, built by .scratch/gif-to-tiff-probe
//    with sharp: left half 220, 36, 34, right half 32, 120, 208, every pixel opaque, but the
//    header still designates a transparent palette index that no pixel uses (sharp meta
//    hasAlpha true).
//  - opaque-noalpha.gif — the same 147 bytes with the Graphic Control Extension
//    transparent-colour flag cleared (the only differing byte): the form with NO designated
//    transparent index (sharp meta hasAlpha false, channels 3).
//
// Probe (.scratch/gif-to-tiff-probe/probe.mjs) mirrors src/tools/image/image-codecs.ts with the
// repo Magick WASM x86 build — the same dist/x86/magick.wasm file the package exports as
// "./magick.wasm", which is what the browser worker loads (identify 'GIF89a'/'GIF87a'; readImages
// frameCount unset, coalesce(), still-branch convert() writing images[0] only even for animated
// input; TIFF prepareOutput sets CompressionMethod.Zip only; verifyOutput re-identifies the bytes
// as TIFF, requiring Photometric RGB):
//  - static.gif blank size -> 372-byte TIFF, 64 × 32, 1 page: Compression 8, Predictor 2,
//    BitsPerSample 8/8/8/8, SamplesPerPixel 4, Photometric 2, ExtraSamples 2, strip 81 bytes;
//    opaque RGB exact for all 1,536 opaque pixels, alpha exact everywhere, transparent quarter
//    alpha 0 with RGB 76, 105, 113 underneath.
//  - Width 32 -> 32 × 16, 426 bytes, strip 135, centres exact, transparent centre alpha 0.
//  - animated.gif -> 372 bytes, 1 page, same tags/pixels as static (first frame only, no green),
//    but NOT byte-identical: the two probe TIFFs differ in a single byte (offset 89, the gap
//    between the 81-byte strip ending at 89 and the directory at 90).
//  - opaque.gif -> 362 bytes, SamplesPerPixel 4, ExtraSamples 2, strip 72, all alpha 255 exact.
//  - opaque-noalpha.gif -> decodes palette-indexed with no alpha; the raw probe TIFF is palette
//    (Photometric 3, SamplesPerPixel 1, BitsPerSample 2, colour map, no Predictor/ExtraSamples),
//    fails the RGB re-check, so the real path throws 'encode' and offers no download. No probe
//    GIF produced a three-sample RGB TIFF, so none is claimed.
//
// Browser-equality note: byte lengths are asserted strictly only for desktop-chromium (the
// bmp-to-tiff treatment); every project asserts TIFF header/tags, format, dimensions and exact
// pixels. A settings refusal, the generic encode/timeout/worker refusals beyond the replayed
// palette encode stop, and a no-file run are not replayed live (siblings reach no verified
// control path for them; the run button sits in the hidden workspace until a file is chosen).
const staticGifPath = fileURLToPath(new URL('./fixtures/examples/gif-to-tiff/static.gif', import.meta.url));
const animatedGifPath = fileURLToPath(new URL('./fixtures/examples/gif-to-tiff/animated.gif', import.meta.url));
const opaqueGifPath = fileURLToPath(new URL('./fixtures/examples/gif-to-tiff/opaque.gif', import.meta.url));
const opaqueNoAlphaGifPath = fileURLToPath(new URL('./fixtures/examples/gif-to-tiff/opaque-noalpha.gif', import.meta.url));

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

// This slug is a BrowserWorkflow tool (workflow 'browser'), so the run button carries data-run
// labelled "Convert GIF to TIFF"; [data-wb-run] is the WorkbenchWorkflow selector and does not
// exist on this page. The locator therefore accepts either attribute, leading with [data-wb-run].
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

test('gif-to-tiff landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/gif-to-tiff/');
});

test('gif-to-tiff test fixtures run through the real controls: TIFF header/tags, exact pixels, width fit, designated-index alpha', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/gif-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(staticGifPath);

  // Defaults (both size fields blank): same dimensions, one ZIP RGBA page, opaque pixels and
  // alpha exact, transparent quarter alpha 0.
  const full = await convert(page, 'static.tiff');
  expect(['II', 'MM']).toContain(full.subarray(0, 2).toString('ascii'));
  expect(full.readUInt16LE(2) === 42 || full.readUInt16BE(2) === 42).toBe(true);
  if (isChromium) expect(full.length).toBe(372);
  const fullSurvey = tiffTags(full);
  expect(fullSurvey.pages).toBe(1);
  expect(fullSurvey.tags.get(256)).toEqual([64]); // ImageWidth
  expect(fullSurvey.tags.get(257)).toEqual([32]); // ImageLength
  expect(fullSurvey.tags.get(258)).toEqual([8, 8, 8, 8]); // BitsPerSample
  expect(fullSurvey.tags.get(259)).toEqual([8]); // Compression: ZIP/Deflate
  expect(fullSurvey.tags.get(262)).toEqual([2]); // Photometric: RGB
  expect(fullSurvey.tags.get(277)).toEqual([4]); // SamplesPerPixel
  expect(fullSurvey.tags.get(279)).toEqual([81]); // StripByteCounts
  expect(fullSurvey.tags.get(317)).toEqual([2]); // Predictor
  expect(fullSurvey.tags.get(338)).toEqual([2]); // ExtraSamples: unassociated alpha
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'tiff', width: 64, height: 32, pages: 1, hasAlpha: true });
  expect(await pixel(full, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 48, 24)).toEqual([32, 120, 208, 255]);
  expect((await pixel(full, 40, 8))[3]).toBe(0); // transparent stays transparent (alpha only asserted live)

  // Width only: fits proportionally to 32 × 16 px; centres exact, transparent centre alpha 0,
  // compression/tag shape unchanged.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'static.tiff');
  if (isChromium) expect(fitted.length).toBe(426);
  const fittedSurvey = tiffTags(fitted);
  expect(fittedSurvey.pages).toBe(1);
  expect(fittedSurvey.tags.get(256)).toEqual([32]);
  expect(fittedSurvey.tags.get(257)).toEqual([16]);
  expect(fittedSurvey.tags.get(259)).toEqual([8]); // Compression stays ZIP after resize
  expect(fittedSurvey.tags.get(277)).toEqual([4]);
  expect(fittedSurvey.tags.get(279)).toEqual([135]);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'tiff', width: 32, height: 16, pages: 1, hasAlpha: true });
  expect(await pixel(fitted, 4, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(fitted, 24, 12)).toEqual([32, 120, 208, 255]);
  expect((await pixel(fitted, 20, 4))[3]).toBe(0);

  // Fully opaque GIF with a designated (but unused) transparent index: still four samples,
  // every alpha exactly 255.
  await page.goto('/image-tools/gif-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(opaqueGifPath);
  const opaqueTiff = await convert(page, 'opaque.tiff');
  if (isChromium) expect(opaqueTiff.length).toBe(362);
  const opaqueSurvey = tiffTags(opaqueTiff);
  expect(opaqueSurvey.pages).toBe(1);
  expect(opaqueSurvey.tags.get(258)).toEqual([8, 8, 8, 8]);
  expect(opaqueSurvey.tags.get(259)).toEqual([8]);
  expect(opaqueSurvey.tags.get(262)).toEqual([2]);
  expect(opaqueSurvey.tags.get(277)).toEqual([4]);
  expect(opaqueSurvey.tags.get(279)).toEqual([72]);
  expect(opaqueSurvey.tags.get(317)).toEqual([2]);
  expect(opaqueSurvey.tags.get(338)).toEqual([2]);
  await expect(sharp(opaqueTiff).metadata()).resolves.toMatchObject({ format: 'tiff', width: 64, height: 32, pages: 1, hasAlpha: true });
  expect(await pixel(opaqueTiff, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(opaqueTiff, 40, 8)).toEqual([32, 120, 208, 255]);
  expect(await pixel(opaqueTiff, 48, 24)).toEqual([32, 120, 208, 255]);
});

test('gif-to-tiff animated fixture: only the first frame is exported, as a single-page TIFF with no second-frame green', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/gif-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(animatedGifPath);

  const out = await convert(page, 'animated.tiff');
  if (isChromium) expect(out.length).toBe(372);
  const survey = tiffTags(out);
  expect(survey.pages).toBe(1); // one page, not one page per frame
  expect(survey.tags.get(259)).toEqual([8]);
  expect(survey.tags.get(277)).toEqual([4]);
  expect(survey.tags.get(279)).toEqual([81]);
  await expect(sharp(out).metadata()).resolves.toMatchObject({ format: 'tiff', width: 64, height: 32, pages: 1, hasAlpha: true });

  // Frame 1 survives exactly: red left half, blue bottom-right, transparent top-right.
  expect(await pixel(out, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(out, 48, 24)).toEqual([32, 120, 208, 255]);
  expect((await pixel(out, 40, 8))[3]).toBe(0);

  // Frame 2 (solid 36, 180, 90 green) does not: every sampled point is far from that green.
  for (const [x, y] of [[8, 16], [40, 8], [48, 24], [0, 0], [63, 31]]) {
    const [r, g, b] = await pixel(out, x, y);
    expect(Math.abs(r - 36) + Math.abs(g - 180) + Math.abs(b - 90), `green distance at ${x},${y}`).toBeGreaterThan(60);
  }
});

test('gif-to-tiff refusals: non-GIF bytes and the no-transparent-index palette GIF are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Bytes without a GIF89a/GIF87a signature are refused as unreadable, not converted.
  await page.goto('/image-tools/gif-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.gif', mimeType: 'image/gif', buffer: Buffer.from('not a gif') });
  await runButton(page).click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 120_000 });
  await expect(invalidError).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // A GIF with no designated transparent index decodes palette-indexed; its palette TIFF fails
  // the tool's RGB re-check, so the run stops with the encode message and no download (probe:
  // raw TIFF Photometric 3 / SamplesPerPixel 1, identify undefined -> encode).
  await page.goto('/image-tools/gif-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(opaqueNoAlphaGifPath);
  await runButton(page).click();
  const encodeError = page.getByRole('alert');
  await expect(encodeError).toBeVisible({ timeout: 120_000 });
  await expect(encodeError).toHaveText(
    'The requested image could not be encoded. Try a smaller image or another output format.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run button sits
  // inside the generic workspace, which stays hidden until a file is chosen, so the workflow's
  // minimum-files guard is UI-unreachable here and no live no-file assertion is made.
  await page.goto('/app/gif-to-tiff/');
  await expect(runButton(page)).toBeHidden();
});

test('gif-to-tiff landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/gif-to-tiff/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for gif-to-tiff stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/gif-to-tiff/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gt-steps')).toHaveCount(0);
});
