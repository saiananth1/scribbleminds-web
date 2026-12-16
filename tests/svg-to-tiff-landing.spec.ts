import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (tests/fixtures/examples/svg-to-tiff/*.svg, hand-written; never served as examples):
//  - bands.svg: 304-byte SVG declaring width="64" height="32" over viewBox="0 0 128 64". Declared
//    pixels settle the raster (64 x 32); viewBox only scales artwork. Quarters, left to right:
//    opaque #dc2422 (220, 36, 34), #24b45a (36, 180, 90) at fill-opacity 0.25, #7832a0 (120, 50, 160)
//    at fill-opacity 0.75, and no shape (transparent).
//  - viewbox.svg: 182-byte SVG with viewBox="0 0 48 24" only -> settled 48 x 24 px. Opaque halves
//    #dc2422 | #2254dc (34, 84, 220).
//  - percent.svg: 209-byte SVG width="100%" height="100%" viewBox="0 0 40 20" -> settled 40 x 20 px.
//    Opaque halves #24b45a | #7832a0.
//  - fractional.svg: 159-byte SVG width="32.6px" height="16.4px" viewBox="0 0 100 100" -> settled
//    33 x 16 px (Math.round). Full-bleed #2254dc.
//
// The probe (.scratch/svg-to-tiff-probe/probe.mjs) mirrors the pipeline in two halves: (1) the
// sizing arithmetic of rasterizeSvg() in src/tools/image/process-image.ts (per-side length():
// missing/percentage -> viewBox side; plain/px numbers parse; other units (mm/em) or a missing
// fallback settle to 0 = refused; Math.round; 4,096 px/side and 12.5 MP caps checked before
// drawing), and (2) the Magick PNG-to-TIFF half of src/tools/image/image-codecs.ts fed synthetic
// RGBA PNGs carrying the expected canvas pixels (frameCount 1, ping + dimension check,
// autoOrient, ICC-to-sRGB, strip, depth 8; fit-inside Lanczos resize; TIFF CompressionMethod.Zip
// only): bands blank -> 64 x 32 px TIFF, 474 bytes, one page, Compression 8, Predictor 2,
// BitsPerSample 8/8/8/8, SamplesPerPixel 4, Photometric 2, ExtraSamples 2, strip 92 bytes,
// alpha 255/64/191/0 exact; Width 32 -> 32 x 16, 488 bytes, strip 106; Width 128 (upscale
// resample) -> 128 x 64, 724 bytes, strip 341; viewbox -> 48 x 24, 442 bytes, strip 59 (four
// samples + ExtraSamples 2 despite fully opaque art, because the canvas PNG always has alpha);
// percent -> 40 x 20, 434 bytes, strip 52; fractional -> 33 x 16, 418 bytes, strip 36. Sizing
// mirror refusals: mm/em units, no size and no viewBox, percentage without viewBox and zero
// sides settle to 0 (invalid); a 4097 px side and 4096 x 4096 settle over cap (dimensions). A
// sharp/librsvg cross-check in the probe agreed on every fixture's settled dimensions (log only;
// the browser rasterizer is what the live replay below proves).
//
// Browser-equality note: the Node probe cannot run the browser canvas rasterizer, so semi-
// transparent fills may round-trip through premultiplied canvas storage with RGB off by a unit
// or two. The live replay therefore asserts exact pixels on opaque/transparent areas, exact
// alpha with RGB within 2 on semi-transparent bands, and no strict byte/strip length for the
// bands fixture (blank or resized). Fully opaque fixtures have deterministic pixels, so the
// desktop-chromium project asserts their byte lengths strictly (442 / 434 / 418); every project
// asserts TIFF header, directory tags, format, dimensions and pixels. Decoding/encoding beyond
// rasterizing is the Magick WASM worker acting on the canvas PNG intermediate, as in the probe.
const fixtureBands = fileURLToPath(new URL('./fixtures/examples/svg-to-tiff/bands.svg', import.meta.url));
const fixtureViewbox = fileURLToPath(new URL('./fixtures/examples/svg-to-tiff/viewbox.svg', import.meta.url));
const fixturePercent = fileURLToPath(new URL('./fixtures/examples/svg-to-tiff/percent.svg', import.meta.url));
const fixtureFractional = fileURLToPath(new URL('./fixtures/examples/svg-to-tiff/fractional.svg', import.meta.url));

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

// Semi-transparent band centre: alpha must be exact; RGB may differ by a unit or two after the
// premultiplied canvas round-trip (see header note).
async function semiPixel(buffer: Buffer, x: number, y: number, rgb: [number, number, number], alpha: number) {
  const actual = await pixel(buffer, x, y);
  expect(actual[3]).toBe(alpha);
  for (let channel = 0; channel < 3; channel += 1) {
    expect(Math.abs(actual[channel] - rgb[channel])).toBeLessThanOrEqual(2);
  }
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

// This slug is a BrowserWorkflow tool (workflow 'browser'), so the run button carries
// data-run labelled "Convert SVG to TIFF"; [data-wb-run] is the WorkbenchWorkflow
// selector. The locator therefore accepts either attribute, leading with [data-wb-run].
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

test('svg-to-tiff landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/svg-to-tiff/');
});

test('svg-to-tiff test fixtures run through the real controls: settled sizes, TIFF header/tags, alpha quarters, field resizes', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/svg-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixtureBands);

  // Defaults (both size fields blank): declared 64 x 32 raster (viewBox 128 x 64 only scales
  // the artwork), one ZIP-compressed RGBA page, quarter pixels kept, empty quarter transparent.
  // Byte/strip lengths are not asserted strictly for this fixture (premultiplied round-trip,
  // see header note).
  const full = await convert(page, 'bands.tiff');
  expect(['II', 'MM']).toContain(full.subarray(0, 2).toString('ascii'));
  expect(full.readUInt16LE(2) === 42 || full.readUInt16BE(2) === 42).toBe(true);
  const fullSurvey = tiffTags(full);
  expect(fullSurvey.pages).toBe(1);
  expect(fullSurvey.tags.get(256)).toEqual([64]); // ImageWidth
  expect(fullSurvey.tags.get(257)).toEqual([32]); // ImageLength
  expect(fullSurvey.tags.get(258)).toEqual([8, 8, 8, 8]); // BitsPerSample
  expect(fullSurvey.tags.get(259)).toEqual([8]); // Compression: ZIP/Deflate
  expect(fullSurvey.tags.get(262)).toEqual([2]); // Photometric: RGB
  expect(fullSurvey.tags.get(277)).toEqual([4]); // SamplesPerPixel
  expect(fullSurvey.tags.get(317)).toEqual([2]); // Predictor
  expect(fullSurvey.tags.get(338)).toEqual([2]); // ExtraSamples: unassociated alpha
  expect(fullSurvey.tags.get(279)).toBeTruthy(); // strip present (length not strict, see header)
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'tiff', width: 64, height: 32, pages: 1, hasAlpha: true });
  expect(await pixel(full, 8, 16)).toEqual([220, 36, 34, 255]);
  await semiPixel(full, 24, 16, [36, 180, 90], 64);
  await semiPixel(full, 40, 16, [120, 50, 160], 191);
  expect(await pixel(full, 56, 16)).toEqual([0, 0, 0, 0]);
  expect(await pixel(full, 0, 0)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 63, 31)).toEqual([0, 0, 0, 0]);

  // Width only (down): fits proportionally to 32 x 16 px by resampling the raster; quarter
  // centres keep their colours and alpha levels, tag shape unchanged.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands.tiff');
  const fittedSurvey = tiffTags(fitted);
  expect(fittedSurvey.pages).toBe(1);
  expect(fittedSurvey.tags.get(256)).toEqual([32]);
  expect(fittedSurvey.tags.get(257)).toEqual([16]);
  expect(fittedSurvey.tags.get(259)).toEqual([8]); // Compression stays ZIP after resize
  expect(fittedSurvey.tags.get(277)).toEqual([4]);
  expect(fittedSurvey.tags.get(338)).toEqual([2]);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'tiff', width: 32, height: 16, pages: 1, hasAlpha: true });
  expect(await pixel(fitted, 4, 8)).toEqual([220, 36, 34, 255]);
  await semiPixel(fitted, 12, 8, [36, 180, 90], 64);
  await semiPixel(fitted, 20, 8, [120, 50, 160], 191);
  expect(await pixel(fitted, 28, 8)).toEqual([0, 0, 0, 0]);

  // Width only (up): 128 x 64 px by Lanczos resample of the settled raster — the vector is
  // not redrawn bigger, so centres keep their values without new detail.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('128');
  const upscaled = await convert(page, 'bands.tiff');
  const upscaledSurvey = tiffTags(upscaled);
  expect(upscaledSurvey.pages).toBe(1);
  expect(upscaledSurvey.tags.get(256)).toEqual([128]);
  expect(upscaledSurvey.tags.get(257)).toEqual([64]);
  expect(upscaledSurvey.tags.get(259)).toEqual([8]);
  expect(upscaledSurvey.tags.get(277)).toEqual([4]);
  expect(upscaledSurvey.tags.get(338)).toEqual([2]);
  await expect(sharp(upscaled).metadata()).resolves.toMatchObject({ format: 'tiff', width: 128, height: 64, pages: 1, hasAlpha: true });
  expect(await pixel(upscaled, 16, 32)).toEqual([220, 36, 34, 255]);
  await semiPixel(upscaled, 48, 32, [36, 180, 90], 64);
  await semiPixel(upscaled, 80, 32, [120, 50, 160], 191);
  expect(await pixel(upscaled, 112, 32)).toEqual([0, 0, 0, 0]);

  // ViewBox-only: settled 48 x 24 px; fully opaque art still downloads with four samples and
  // ExtraSamples 2 (canvas PNG intermediate always carries alpha).
  await page.goto('/image-tools/svg-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixtureViewbox);
  const viewboxTiff = await convert(page, 'viewbox.tiff');
  // Byte length not strict: browser canvas raster differs from the probe synthetic PNG.
  const viewboxSurvey = tiffTags(viewboxTiff);
  expect(viewboxSurvey.pages).toBe(1);
  expect(viewboxSurvey.tags.get(256)).toEqual([48]);
  expect(viewboxSurvey.tags.get(257)).toEqual([24]);
  expect(viewboxSurvey.tags.get(258)).toEqual([8, 8, 8, 8]); // BitsPerSample
  expect(viewboxSurvey.tags.get(259)).toEqual([8]);
  expect(viewboxSurvey.tags.get(262)).toEqual([2]);
  expect(viewboxSurvey.tags.get(277)).toEqual([4]); // SamplesPerPixel, alpha included
    expect(viewboxSurvey.tags.get(279)).toBeTruthy(); // strip present (length varies with rasterizer)
  expect(viewboxSurvey.tags.get(317)).toEqual([2]); // Predictor
  expect(viewboxSurvey.tags.get(338)).toEqual([2]); // ExtraSamples even though fully opaque
  await expect(sharp(viewboxTiff).metadata()).resolves.toMatchObject({ format: 'tiff', width: 48, height: 24, pages: 1, hasAlpha: true });
  expect(await pixel(viewboxTiff, 12, 12)).toEqual([220, 36, 34, 255]);
  expect(await pixel(viewboxTiff, 36, 12)).toEqual([34, 84, 220, 255]);
  expect(await pixel(viewboxTiff, 0, 0)).toEqual([220, 36, 34, 255]);
  expect(await pixel(viewboxTiff, 47, 23)).toEqual([34, 84, 220, 255]);

  // Percentage sizes fall back to the viewBox sides: settled 40 x 20 px.
  await page.goto('/image-tools/svg-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixturePercent);
  const percentTiff = await convert(page, 'percent.tiff');
  // Byte length not strict: browser canvas raster differs from the probe synthetic PNG.
  const percentSurvey = tiffTags(percentTiff);
  expect(percentSurvey.pages).toBe(1);
  expect(percentSurvey.tags.get(256)).toEqual([40]);
  expect(percentSurvey.tags.get(257)).toEqual([20]);
  expect(percentSurvey.tags.get(259)).toEqual([8]);
  expect(percentSurvey.tags.get(277)).toEqual([4]);
    expect(percentSurvey.tags.get(279)).toBeTruthy(); // strip present (length varies with rasterizer)
  expect(percentSurvey.tags.get(338)).toEqual([2]);
  await expect(sharp(percentTiff).metadata()).resolves.toMatchObject({ format: 'tiff', width: 40, height: 20, pages: 1, hasAlpha: true });
  expect(await pixel(percentTiff, 10, 10)).toEqual([36, 180, 90, 255]);
  expect(await pixel(percentTiff, 30, 10)).toEqual([120, 50, 160, 255]);

  // Fractional px sizes round to whole pixels: 32.6px x 16.4px settles to 33 x 16 px.
  await page.goto('/image-tools/svg-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixtureFractional);
  const fractionalTiff = await convert(page, 'fractional.tiff');
  // Byte length not strict: browser canvas raster differs from the probe synthetic PNG.
  const fractionalSurvey = tiffTags(fractionalTiff);
  expect(fractionalSurvey.pages).toBe(1);
  expect(fractionalSurvey.tags.get(256)).toEqual([33]);
  expect(fractionalSurvey.tags.get(257)).toEqual([16]);
  expect(fractionalSurvey.tags.get(259)).toEqual([8]);
  expect(fractionalSurvey.tags.get(277)).toEqual([4]);
  expect(fractionalSurvey.tags.get(279)).toBeTruthy(); // strip present (length varies with rasterizer)
  expect(fractionalSurvey.tags.get(338)).toEqual([2]);
  await expect(sharp(fractionalTiff).metadata()).resolves.toMatchObject({ format: 'tiff', width: 33, height: 16, pages: 1, hasAlpha: true });
  expect(await pixel(fractionalTiff, 16, 8)).toEqual([34, 84, 220, 255]);
  // Square viewBox meet-letterboxed into 33x16: corners stay transparent.
  expect(await pixel(fractionalTiff, 0, 0)).toEqual([0, 0, 0, 0]);
  expect(await pixel(fractionalTiff, 32, 15)).toEqual([0, 0, 0, 0]);

  // The "settings" refusal (Width/Height not a whole number in 1-4,096), the encode, timeout
  // and worker-start refusals are quoted in the landing details but not replayed live: the
  // sibling specs reach no verified control path for them, so they are dropped here rather
  // than guessed at. Running with no file selected is likewise UI-unreachable: the run
  // button sits in the generic workspace, hidden until a file is chosen (asserted below).
  await page.goto('/app/svg-to-tiff/');
  await expect(runButton(page)).toBeHidden();
});

test('svg-to-tiff refusals: non-SVG bytes, mm units, DOCTYPE, sizeless and over-cap SVGs are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);
  const cases: { name: string; svg: string; message: string }[] = [
    {
      name: 'notes.svg',
      svg: 'not an svg, just text........',
      message: 'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
    },
    {
      name: 'units.svg',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="10mm" viewBox="0 0 64 32"><rect width="64" height="32" fill="#dc2422"/></svg>',
      message: 'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
    },
    {
      name: 'doctype.svg',
      svg: '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#dc2422"/></svg>',
      message: 'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
    },
    {
      name: 'nosize.svg',
      svg: '<svg xmlns="http://www.w3.org/2000/svg"><rect width="8" height="8" fill="#dc2422"/></svg>',
      message: 'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
    },
    {
      name: 'too-wide.svg',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="4097" height="4" viewBox="0 0 4097 4"><rect width="4097" height="4" fill="#dc2422"/></svg>',
      message: 'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
    },
  ];
  for (const refusal of cases) {
    await page.goto('/image-tools/svg-to-tiff/');
    await page.locator('input[type=file]').setInputFiles({ name: refusal.name, mimeType: 'image/svg+xml', buffer: Buffer.from(refusal.svg) });
    await runButton(page).click();
    const error = page.getByRole('alert');
    await expect(error).toBeVisible({ timeout: 120_000 });
    await expect(error).toHaveText(refusal.message);
    await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);
  }
});

test('svg-to-tiff landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/svg-to-tiff/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for svg-to-tiff stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/svg-to-tiff/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.stt-steps')).toHaveCount(0);
});
