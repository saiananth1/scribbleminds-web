import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (tests/fixtures/examples/png-to-tiff/*.png; bands/palette/gray are identical bytes copied
// from the png-to-avif fixtures as starting bytes, opaque-rgb.png was built by the probe with sharp):
//  - bands.png: 64 x 32 px, 205-byte 8-bit RGBA PNG (IHDR colour type 6). Four 16 px bands: opaque
//    (220, 36, 34, 255), transparent (10, 20, 30, 0), half (36, 180, 90, 128), opaque (240, 200, 40, 255).
//  - palette.png: 64 x 32 px, 131-byte 4-bit indexed PNG (colour type 3, PLTE chunk), opaque bands
//    (220, 36, 34), (34, 84, 220), (36, 180, 90), (240, 200, 40).
//  - gray.png: 64 x 32 px, 127-byte 8-bit grayscale PNG (colour type 0), levels 40 / 110 / 180 / 230.
//  - opaque-rgb.png: 64 x 32 px, 184-byte 8-bit truecolour PNG (colour type 2), same four opaque colours.
// Sharp decodes every PNG fixture in this environment, so source pixels are pinned directly.
//
// The probe (.scratch/png-to-tiff-probe/probe.mjs + probe2.mjs) mirrors src/tools/image/image-codecs.ts
// with the repo Magick WASM x86 build (identify: PNG signature + chunk walk to first IDAT, acTL ->
// 'sequence'; readImages pinned Png frameCount 1, ping + dimension check, read again, autoOrient,
// ICC-to-sRGB or set sRGB, strip, depth 8; fit-inside Lanczos resize; prepareOutput for tiff sets
// CompressionMethod.Zip only; verifyOutput re-identifies the bytes and requires Photometric 2):
// bands.png blank size -> 64 x 32 px TIFF, 474 bytes, one page, Compression 8, Predictor 2,
// BitsPerSample 8/8/8/8, SamplesPerPixel 4, Photometric 2, ExtraSamples 2, strip 92 bytes, pixels exact
// at every pixel vs the decoded PNG (RGB under alpha 0 included); Width 32 -> 32 x 16, 470 bytes,
// strip 88, opaque/half centres exact but the transparent centre becomes 0, 0, 0, 0.
// opaque-rgb.png -> 446 bytes, SamplesPerPixel 3, BitsPerSample 8/8/8, no ExtraSamples, strip 78,
// pixels exact. palette.png and gray.png decode, but their captured TIFF writes (412 B palette:
// Photometric 3, SamplesPerPixel 1, BitsPerSample 2, colour map, strip 25; 398 B gray: Photometric 1,
// SamplesPerPixel 1, BitsPerSample 8, Predictor 2, strip 36) fail verifyOutput in the exact-callback
// probe2 mirror (write threw 'encode'), so the live tool refuses them with the encode message and no
// download. An interlaced (Adam7) copy decoded identically to the same 474 B TIFF; an eXIf
// orientation-6 copy auto-oriented 64 x 32 -> 32 x 64 (470 B TIFF, strip 87). A 4,097 px-wide PNG was
// reported by the ping and stopped by the dimension check. A corrupted-IDAT copy threw at the read
// step in the probe; the worker classifies that path outside its inner try, so it is quoted in the
// landing's could-not-be-read entry but not live-replayed (preview handling is not controlled here).
//
// Browser-equality note: the Node probe does not by itself prove the in-browser Worker writes
// byte-identical output, so no stored expected TIFF is compared byte-for-byte. The desktop-chromium
// project asserts byte length strictly (474 / 470 / 446, the same Chromium-strict treatment of encoded
// length as bmp-to-tiff-landing.spec.ts); every project asserts TIFF header, directory tags, format,
// dimensions and exact pixels. Decoding/encoding here is the Magick WASM worker, not a native browser
// PNG decoder, createImageBitmap or canvas, so native PNG support differences between Chromium and
// WebKit should not change the decoded pixels.
const fixtureBands = fileURLToPath(new URL('./fixtures/examples/png-to-tiff/bands.png', import.meta.url));
const fixturePalette = fileURLToPath(new URL('./fixtures/examples/png-to-tiff/palette.png', import.meta.url));
const fixtureGray = fileURLToPath(new URL('./fixtures/examples/png-to-tiff/gray.png', import.meta.url));
const fixtureOpaqueRgb = fileURLToPath(new URL('./fixtures/examples/png-to-tiff/opaque-rgb.png', import.meta.url));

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

function pngChunkTypes(bytes: Buffer): string[] {
  const types: string[] = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    types.push(bytes.subarray(offset + 4, offset + 8).toString('ascii'));
    offset += 12 + length;
    if (types[types.length - 1] === 'IEND') break;
  }
  return types;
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
// data-run labelled "Convert PNG to TIFF"; [data-wb-run] is the WorkbenchWorkflow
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

// CRC32 (PNG polynomial) for the acTL chunk crafted in the refusals test below.
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();
function crc32(bytes: Buffer): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function withActlChunk(png: Buffer): Buffer {
  // Insert an acTL chunk (num_frames 2, num_plays 0) immediately before the first IDAT, as an APNG does.
  let offset = 8;
  while (offset + 12 <= png.length) {
    const length = png.readUInt32BE(offset);
    if (png.subarray(offset + 4, offset + 8).toString('ascii') === 'IDAT') {
      const data = Buffer.alloc(8);
      data.writeUInt32BE(2, 0);
      data.writeUInt32BE(0, 4);
      const body = Buffer.concat([Buffer.from('acTL', 'ascii'), data]);
      const chunk = Buffer.alloc(4 + body.length + 4);
      chunk.writeUInt32BE(data.length, 0);
      body.copy(chunk, 4);
      chunk.writeUInt32BE(crc32(body), 4 + body.length);
      return Buffer.concat([png.subarray(0, offset), chunk, png.subarray(offset)]);
    }
    offset += 12 + length;
  }
  throw new Error('no IDAT chunk found');
}

test('png-to-tiff landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/png-to-tiff/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/png-to-tiff\/$/);
  await expect(page.getByRole('heading', { name: 'Convert PNG to TIFF', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'zip-alpha-one-page', 'png-variants', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.ptt-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // Fixtures: IHDR fields, chunk lists and sharp-decoded pixels pinned directly.
  const bands = await readFile(fixtureBands);
  expect(bands.length).toBe(205);
  expect(bands.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(bands.readUInt32BE(16)).toBe(64);
  expect(bands.readUInt32BE(20)).toBe(32);
  expect(bands[24]).toBe(8); // bit depth
  expect(bands[25]).toBe(6); // colour type: truecolour with alpha
  expect(bands[28]).toBe(0); // not interlaced
  expect(pngChunkTypes(bands)).toEqual(['IHDR', 'pHYs', 'IDAT', 'IEND']);
  expect(await pixel(bands, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(bands, 24, 16)).toEqual([10, 20, 30, 0]);
  expect(await pixel(bands, 40, 16)).toEqual([36, 180, 90, 128]);
  expect(await pixel(bands, 56, 16)).toEqual([240, 200, 40, 255]);

  const palette = await readFile(fixturePalette);
  expect(palette.length).toBe(131);
  expect(palette.readUInt32BE(16)).toBe(64);
  expect(palette.readUInt32BE(20)).toBe(32);
  expect(palette[24]).toBe(4); // bit depth: palette indices
  expect(palette[25]).toBe(3); // colour type: indexed
  expect(pngChunkTypes(palette)).toContain('PLTE');
  expect(pngChunkTypes(palette)).toContain('IDAT');
  expect(await pixel(palette, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(palette, 24, 16)).toEqual([34, 84, 220, 255]);
  expect(await pixel(palette, 40, 16)).toEqual([36, 180, 90, 255]);
  expect(await pixel(palette, 56, 16)).toEqual([240, 200, 40, 255]);

  const gray = await readFile(fixtureGray);
  expect(gray.length).toBe(127);
  expect(gray[24]).toBe(8);
  expect(gray[25]).toBe(0); // colour type: grayscale
  expect(pngChunkTypes(gray)).toContain('IDAT');
  expect(await pixel(gray, 8, 16)).toEqual([40, 40, 40, 255]);
  expect(await pixel(gray, 24, 16)).toEqual([110, 110, 110, 255]);
  expect(await pixel(gray, 40, 16)).toEqual([180, 180, 180, 255]);
  expect(await pixel(gray, 56, 16)).toEqual([230, 230, 230, 255]);

  const opaqueRgb = await readFile(fixtureOpaqueRgb);
  expect(opaqueRgb.length).toBe(184);
  expect(opaqueRgb.readUInt32BE(16)).toBe(64);
  expect(opaqueRgb.readUInt32BE(20)).toBe(32);
  expect(opaqueRgb[24]).toBe(8);
  expect(opaqueRgb[25]).toBe(2); // colour type: truecolour, no alpha
  await expect(sharp(opaqueRgb).metadata()).resolves.toMatchObject({ format: 'png', width: 64, height: 32, hasAlpha: false });
  expect(await pixel(opaqueRgb, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(opaqueRgb, 24, 16)).toEqual([34, 84, 220, 255]);
  expect(await pixel(opaqueRgb, 40, 16)).toEqual([36, 180, 90, 255]);
  expect(await pixel(opaqueRgb, 56, 16)).toEqual([240, 200, 40, 255]);

  // Steps quote the real controls; there is no quality slider for TIFF output.
  const steps = page.locator('.ptt-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose PNG');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('no quality slider');
  await expect(steps).toContainText('Convert PNG to TIFF');
  await expect(steps).toContainText('photo.tiff');

  // Worked example carries the probe-verified dimensions, bytes, pixels and TIFF tags.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('64 × 32');
  await expect(worked).toContainText('205 B');
  await expect(worked).toContainText('474 B');
  await expect(worked).toContainText('220, 36, 34');
  await expect(worked).toContainText('10, 20, 30');
  await expect(worked).toContainText('Compression 8');
  await expect(worked).toContainText('Predictor 2');
  await expect(worked).toContainText('SamplesPerPixel 4');
  await expect(worked).toContainText('ExtraSamples 2');
  await expect(worked).toContainText('92-byte strip');
  await expect(worked).toContainText('Width to 32');
  await expect(worked).toContainText('32 × 16');
  await expect(worked).toContainText('470 B');
  await expect(worked).toContainText('0, 0, 0, 0');

  // ZIP/alpha section: ZIP only with Predictor 2, unassociated alpha, opaque RGB, one page.
  const zipAlpha = page.locator('section[aria-labelledby="zip-alpha-one-page"]');
  await expect(zipAlpha).toContainText('ZIP');
  await expect(zipAlpha).toContainText('no quality');
  await expect(zipAlpha).toContainText('horizontal differencing');
  await expect(zipAlpha).toContainText('four samples per pixel');
  await expect(zipAlpha).toContainText('unassociated');
  await expect(zipAlpha).toContainText('184 B');
  await expect(zipAlpha).toContainText('446 B');
  await expect(zipAlpha).toContainText('SamplesPerPixel 3');
  await expect(zipAlpha).toContainText('single page');

  // Variants section: signature walk, palette/gray re-check refusals, interlace + eXIf probes, sRGB.
  const variants = page.locator('section[aria-labelledby="png-variants"]');
  await expect(variants).toContainText('acTL');
  await expect(variants).toContainText('PLTE');
  await expect(variants).toContainText('Photometric 3');
  await expect(variants).toContainText('412 B');
  await expect(variants).toContainText('Photometric 1');
  await expect(variants).toContainText('398 B');
  await expect(variants).toContainText('Adam7');
  await expect(variants).toContainText('230 B');
  await expect(variants).toContainText('eXIf');
  await expect(variants).toContainText('32 × 64');
  await expect(variants).toContainText('8-bit sRGB');
  await expect(variants).toContainText('stripped');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.ptt-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('photo.tiff');
  await expect(details).toContainText('This file could not be read as a supported image. Choose a valid file in one of the listed formats.');
  await expect(details).toContainText('Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.');
  await expect(details).toContainText('This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.');
  await expect(details).toContainText('Check the image settings and try again.');
  await expect(details).toContainText('The requested image could not be encoded. Try a smaller image or another output format.');
  await expect(details).toContainText('Processing took too long on this device. Try a smaller image or fewer frames.');
  await expect(details).toContainText('The image processor could not start. Reload the page or try a current browser.');

  // Visible FAQs and structured data align 1:1 (6 generated questions for this pair).
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity).toHaveLength(6);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('png-to-tiff fixtures run through the real controls: TIFF header/tags, exact RGBA and opaque RGB pixels, width fit', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/png-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixtureBands);

  // Defaults (both size fields blank): dimensions unchanged, one ZIP-compressed RGBA page,
  // band pixels exact — including the colour stored under alpha 0.
  const full = await convert(page, 'bands.tiff');
  expect(['II', 'MM']).toContain(full.subarray(0, 2).toString('ascii'));
  expect(full.readUInt16LE(2) === 42 || full.readUInt16BE(2) === 42).toBe(true);
  if (isChromium) expect(full.length).toBe(474);
  const fullSurvey = tiffTags(full);
  expect(fullSurvey.pages).toBe(1);
  expect(fullSurvey.tags.get(256)).toEqual([64]); // ImageWidth
  expect(fullSurvey.tags.get(257)).toEqual([32]); // ImageLength
  expect(fullSurvey.tags.get(258)).toEqual([8, 8, 8, 8]); // BitsPerSample
  expect(fullSurvey.tags.get(259)).toEqual([8]); // Compression: ZIP/Deflate
  expect(fullSurvey.tags.get(262)).toEqual([2]); // Photometric: RGB
  expect(fullSurvey.tags.get(277)).toEqual([4]); // SamplesPerPixel
  expect(fullSurvey.tags.get(279)).toEqual([92]); // StripByteCounts
  expect(fullSurvey.tags.get(317)).toEqual([2]); // Predictor: horizontal differencing
  expect(fullSurvey.tags.get(338)).toEqual([2]); // ExtraSamples: unassociated alpha
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'tiff', width: 64, height: 32, pages: 1, hasAlpha: true });
  expect(await pixel(full, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 24, 16)).toEqual([10, 20, 30, 0]);
  expect(await pixel(full, 40, 16)).toEqual([36, 180, 90, 128]);
  expect(await pixel(full, 56, 16)).toEqual([240, 200, 40, 255]);
  expect(await pixel(full, 0, 0)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 63, 31)).toEqual([240, 200, 40, 255]);

  // Every pixel exact vs the sharp-decoded PNG (probe: maxAbsDiff 0 over all channel samples).
  const decodedPng = await sharp(await readFile(fixtureBands)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const decodedTiff = await sharp(full).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(decodedTiff.info.width).toBe(decodedPng.info.width);
  expect(decodedTiff.info.height).toBe(decodedPng.info.height);
  expect(Buffer.compare(decodedTiff.data, decodedPng.data)).toBe(0);

  // Width only: fits proportionally to 32 x 16 px; opaque and half-transparent centres unchanged,
  // the transparent centre loses its hidden colour to the resize (probe: 0, 0, 0, 0) but alpha stays 0.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands.tiff');
  if (isChromium) expect(fitted.length).toBe(470);
  const fittedSurvey = tiffTags(fitted);
  expect(fittedSurvey.pages).toBe(1);
  expect(fittedSurvey.tags.get(256)).toEqual([32]);
  expect(fittedSurvey.tags.get(257)).toEqual([16]);
  expect(fittedSurvey.tags.get(259)).toEqual([8]); // Compression stays ZIP after resize
  expect(fittedSurvey.tags.get(277)).toEqual([4]);
  expect(fittedSurvey.tags.get(279)).toEqual([88]);
  expect(fittedSurvey.tags.get(338)).toEqual([2]);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'tiff', width: 32, height: 16, pages: 1, hasAlpha: true });
  expect(await pixel(fitted, 4, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(fitted, 12, 8)).toEqual([0, 0, 0, 0]);
  expect(await pixel(fitted, 20, 8)).toEqual([36, 180, 90, 128]);
  expect(await pixel(fitted, 28, 8)).toEqual([240, 200, 40, 255]);

  // Opaque truecolour PNG: three samples, no ExtraSamples, pixels exact at the band centres.
  await page.goto('/image-tools/png-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixtureOpaqueRgb);
  const opaque = await convert(page, 'opaque-rgb.tiff');
  if (isChromium) expect(opaque.length).toBe(446);
  const opaqueSurvey = tiffTags(opaque);
  expect(opaqueSurvey.pages).toBe(1);
  expect(opaqueSurvey.tags.get(258)).toEqual([8, 8, 8]); // BitsPerSample
  expect(opaqueSurvey.tags.get(259)).toEqual([8]);
  expect(opaqueSurvey.tags.get(262)).toEqual([2]);
  expect(opaqueSurvey.tags.get(277)).toEqual([3]); // SamplesPerPixel
  expect(opaqueSurvey.tags.get(279)).toEqual([78]);
  expect(opaqueSurvey.tags.get(317)).toEqual([2]);
  expect(opaqueSurvey.tags.has(338)).toBe(false); // no ExtraSamples for an opaque source
  await expect(sharp(opaque).metadata()).resolves.toMatchObject({ format: 'tiff', width: 64, height: 32, pages: 1, hasAlpha: false });
  expect(await pixel(opaque, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(opaque, 24, 16)).toEqual([34, 84, 220, 255]);
  expect(await pixel(opaque, 40, 16)).toEqual([36, 180, 90, 255]);
  expect(await pixel(opaque, 56, 16)).toEqual([240, 200, 40, 255]);

  // The "settings" refusal (Width/Height not a whole number in 1-4,096), the timeout and
  // worker-start refusals are quoted in the landing details but not replayed live: the sibling
  // specs reach no verified control path for them, so they are dropped here rather than guessed
  // at. Running with no file selected is likewise UI-unreachable: the run button sits in the
  // generic workspace, hidden until a file is chosen (asserted in the refusals test below).
});

test('png-to-tiff refusals: non-PNG bytes, an APNG sequence, and palette/gray PNGs are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Plain text named .png fails the PNG signature identifier and is refused as unreadable.
  await page.goto('/image-tools/png-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a png file at all') });
  await runButton(page).click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 120_000 });
  await expect(invalidError).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // Genuine JPG bytes named .png identify as JPG, not the expected PNG, and get the same refusal.
  const jpg = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).jpeg().toBuffer();
  await page.goto('/image-tools/png-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.png', mimeType: 'image/png', buffer: jpg });
  await runButton(page).click();
  const jpgError = page.getByRole('alert');
  await expect(jpgError).toBeVisible({ timeout: 120_000 });
  await expect(jpgError).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // The bands fixture with an acTL chunk inserted before IDAT: the identifier throws 'sequence'
  // before any decode, so the run is refused as an animated PNG rather than converted.
  await page.goto('/image-tools/png-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'animated.png',
    mimeType: 'image/png',
    buffer: withActlChunk(await readFile(fixtureBands)),
  });
  await runButton(page).click();
  const sequenceError = page.getByRole('alert');
  await expect(sequenceError).toBeVisible({ timeout: 120_000 });
  await expect(sequenceError).toHaveText(
    'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // Palette PNG: decodes, but the encoder writes a Photometric 3 palette TIFF whose bytes fail the
  // RGB-only re-check in verifyOutput, so the run stops with the encode message and no download.
  await page.goto('/image-tools/png-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixturePalette);
  await runButton(page).click();
  const paletteError = page.getByRole('alert');
  await expect(paletteError).toBeVisible({ timeout: 120_000 });
  await expect(paletteError).toHaveText(
    'The requested image could not be encoded. Try a smaller image or another output format.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // Grayscale PNG: same re-check refusal (Photometric 1 write), same encode message, no download.
  await page.goto('/image-tools/png-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixtureGray);
  await runButton(page).click();
  const grayError = page.getByRole('alert');
  await expect(grayError).toBeVisible({ timeout: 120_000 });
  await expect(grayError).toHaveText(
    'The requested image could not be encoded. Try a smaller image or another output format.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run button sits
  // inside the generic workspace, which stays hidden until a file is chosen.
  await page.goto('/app/png-to-tiff/');
  await expect(runButton(page)).toBeHidden();
});

test('png-to-tiff landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/png-to-tiff/');
    await expectPublicGuide(page);
    await expect(page.locator('.ptt-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for png-to-tiff stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/png-to-tiff/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ptt-steps')).toHaveCount(0);
});
