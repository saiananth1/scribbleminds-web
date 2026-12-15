import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (tests/fixtures/examples/tga-to-tiff/*.tga, hand-built by
// .scratch/tga-to-tiff-probe/probe.mjs; 18-byte header, no identification field, no footer,
// pixels stored BGR(A) with no row padding):
//  - bands-bottom.tga: 64 x 32 px, 6,162-byte uncompressed 24-bit TGA (type 2, colour-map
//    type 0, descriptor 0x00 = lower-left origin, so the first stored row is the bottom row).
//    Four 16 px bands: red (220, 36, 34), blue (34, 84, 220), green top / purple (120, 50, 160)
//    bottom, amber (240, 200, 40). The split third band proves the origin bit was honoured.
//  - bands-top.tga: identical logical picture and size, descriptor 0x20 = upper-left origin
//    (first stored row is the top row).
//  - bands-alpha.tga: 64 x 32 px, 8,210-byte 32-bit TGA (type 2, descriptor 0x28 = upper-left
//    origin + 8 attribute bits). Four bands with alpha 255, 255, 128 and 0 (last band 0, 0, 0).
// Sharp cannot decode TGA in this environment, so source pixels are pinned by the hand-built
// logical values, the probe's Magick mirror read (TGA -> PNG side channel, sharp-decoded), and
// the sharp-decoded TIFF outputs in the probe and the live replay below.
//
// The probe (.scratch/tga-to-tiff-probe/probe.mjs, plus probe2.mjs for the ID-field check)
// mirrors src/tools/image/image-codecs.ts with the repo Magick WASM x86 build and the worker's
// ResourceLimits (identifyTga: a 'TRUEVISION-XFILE.' footer signature near the end of the
// file, or colour-map type 0 + type 2 + depth 24/32 + sides <= 4096 + exact
// length 18 + idLength + pixel bytes (+26 with footer); descriptor byte unchecked; readImages:
// frameCount 1, ping + dimension checks, autoOrient, ICC-to-sRGB, strip, depth 8; fit-inside
// Lanczos resize; prepareOutput for tiff sets CompressionMethod.Zip only, no quality or alpha
// removal): bands-bottom blank size -> 64 x 32 px TIFF, 370 bytes, one page, Compression 8,
// Predictor 2, BitsPerSample 8/8/8, SamplesPerPixel 3, Photometric 2, strip 94 bytes, no
// ExtraSamples; Width 32 -> 32 x 16, 440 bytes, strip 163; bands-top -> identical 370 bytes;
// bands-alpha -> 380 bytes, SamplesPerPixel 4, BitsPerSample 8/8/8/8, ExtraSamples 2, strip 90,
// alpha 255/255/128/0 exact; alpha Width 32 -> 386 bytes, strip 96. Probe gate findings pinned
// in refusals: a footer-carrying RLE (type 10) file passes identifyTga's footer path and decodes
// in Magick, while the same file without a footer, a truncated TGA (first 100 bytes) and a
// 4,097 px-wide footerless TGA all fail identify and classify as tgaVariant via isTgaLike; a
// 4,097 px-wide file WITH a footer passes identify, pings, and stops at the dimension check.
// The identification-field shift found in probe2 is documented in the landing details only and
// is not replayed live (it needs a hand-built ID file through the real controls; no fixture).
//
// Browser-equality note: the Node probe does not by itself prove the in-browser Worker writes
// byte-identical output, so no stored expected TIFF is compared byte-for-byte, except the two
// origin copies against each other within the same live run (same decoded pixels, same encoder).
// The desktop-chromium project asserts byte length strictly (370 / 440 / 370 / 380 / 386, the
// same Chromium-strict treatment of encoded length as bmp-to-tiff-landing.spec.ts); every
// project asserts TIFF header, directory tags, format, dimensions and exact pixels. Decoding/
// encoding here is the Magick WASM worker, not a native browser TGA decoder, createImageBitmap
// or canvas, so native TGA support differences between Chromium and WebKit should not change
// the decoded pixels.
const fixtureBottom = fileURLToPath(new URL('./fixtures/examples/tga-to-tiff/bands-bottom.tga', import.meta.url));
const fixtureTop = fileURLToPath(new URL('./fixtures/examples/tga-to-tiff/bands-top.tga', import.meta.url));
const fixtureAlpha = fileURLToPath(new URL('./fixtures/examples/tga-to-tiff/bands-alpha.tga', import.meta.url));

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

// This slug is a BrowserWorkflow tool (workflow 'browser'), so the run button carries
// data-run labelled "Convert TGA to TIFF"; [data-wb-run] is the WorkbenchWorkflow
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

// A full pixel array for a 4097 x 4 all-white 24-bit type-2 TGA (no footer), matching the
// exact-length header arithmetic identifyTga uses, so only the width fails its <= 4096 rule.
function wideTga() {
  const width = 4097;
  const height = 4;
  const buffer = Buffer.alloc(18 + width * height * 3, 255);
  buffer[0] = 0; // id length
  buffer[1] = 0; // colour-map type (must be 0 for the TGA-like survey)
  buffer[2] = 2; // type: uncompressed true-colour
  buffer[17] = 0; // descriptor
  buffer.writeUInt16LE(width, 12);
  buffer.writeUInt16LE(height, 14);
  buffer[16] = 24;
  return buffer;
}

// A 4 x 2 run-length-encoded (type 10) 24-bit TGA with no footer: two raw packets of four
// red pixels each (BGR 0, 0, 255), top origin. The probe's direct Magick read decoded this;
// the tool's identify gate rejects it before any read (see landing details for the footer path).
function rleTga() {
  const header = Buffer.alloc(18);
  header[2] = 10;
  header.writeUInt16LE(4, 12);
  header.writeUInt16LE(2, 14);
  header[16] = 24;
  header[17] = 0x20;
  const packet = Buffer.from([0x03, 0, 0, 255, 0, 0, 255, 0, 0, 255, 0, 0, 255]);
  return Buffer.concat([header, packet, packet]);
}

test('tga-to-tiff landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/tga-to-tiff/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/tga-to-tiff\/$/);
  await expect(page.getByRole('heading', { name: 'Convert TGA to TIFF', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'zip-alpha-origin', 'reading-tga', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.ttg-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // Test fixtures: hand-built TGA headers (sharp has no TGA decoder here, so source pixels are
  // asserted through the probe's mirror read and the converted TIFFs in the live replay).
  const bottom = await readFile(fixtureBottom);
  expect(bottom.length).toBe(6162); // 18 header + 64 x 32 x 3 pixel bytes, no ID, no footer
  expect(bottom[0]).toBe(0); // identification length
  expect(bottom[1]).toBe(0); // colour-map type
  expect(bottom[2]).toBe(2); // type: uncompressed true-colour
  expect(bottom.readUInt16LE(12)).toBe(64);
  expect(bottom.readUInt16LE(14)).toBe(32);
  expect(bottom[16]).toBe(24);
  expect(bottom[17]).toBe(0x00); // descriptor: lower-left origin
  expect([...bottom.subarray(18, 21)]).toEqual([34, 36, 220]); // first stored pixel is BGR for red (220, 36, 34), bottom row first
  const top = await readFile(fixtureTop);
  expect(top.length).toBe(6162);
  expect(top[17]).toBe(0x20); // descriptor: upper-left origin, first stored row is the top row
  expect([...top.subarray(18, 21)]).toEqual([34, 36, 220]);
  const alpha = await readFile(fixtureAlpha);
  expect(alpha.length).toBe(8210); // 18 + 64 x 32 x 4
  expect(alpha[2]).toBe(2);
  expect(alpha[16]).toBe(32);
  expect(alpha[17]).toBe(0x28); // upper-left origin + 8 attribute (alpha) bits
  expect([...alpha.subarray(18, 22)]).toEqual([34, 36, 220, 255]); // BGRA for red, alpha 255

  // Steps quote the real controls; there is no quality slider for TIFF output.
  const steps = page.locator('.ttg-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose TGA');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('no quality slider');
  await expect(steps).toContainText('Convert TGA to TIFF');
  await expect(steps).toContainText('photo.tiff');

  // Worked example carries the probe-verified dimensions, bytes, pixels, origin proof and TIFF tags.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('64 × 32');
  await expect(worked).toContainText('6,162 B');
  await expect(worked).toContainText('370 B');
  await expect(worked).toContainText('220, 36, 34');
  await expect(worked).toContainText('120, 50, 160');
  await expect(worked).toContainText('first stored row is the bottom row');
  await expect(worked).toContainText('upper-left origin');
  await expect(worked).toContainText('Width to 32');
  await expect(worked).toContainText('32 × 16');
  await expect(worked).toContainText('440 B');
  await expect(worked).toContainText('Compression 8');
  await expect(worked).toContainText('Predictor 2');
  await expect(worked).toContainText('SamplesPerPixel 3');
  await expect(worked).toContainText('94 bytes');

  // ZIP/alpha section: ZIP with no quality choice, opaque 24-bit, 32-bit alpha kept, one page.
  const zipAlpha = page.locator('section[aria-labelledby="zip-alpha-origin"]');
  await expect(zipAlpha).toContainText('ZIP');
  await expect(zipAlpha).toContainText('no quality');
  await expect(zipAlpha).toContainText('three samples');
  await expect(zipAlpha).toContainText('four samples per pixel');
  await expect(zipAlpha).toContainText('alpha 128');
  await expect(zipAlpha).toContainText('8,210 B');
  await expect(zipAlpha).toContainText('380 B');
  await expect(zipAlpha).toContainText('ExtraSamples 2');
  await expect(zipAlpha).toContainText('single page');
  await expect(zipAlpha.locator('a[href="/image-tools/tga-to-png/"]')).toBeVisible();

  // Reading section: footer-or-header gate, BGR(A) packed bytes, origin bits, 8-bit sRGB.
  const reading = page.locator('section[aria-labelledby="reading-tga"]');
  await expect(reading).toContainText('TRUEVISION-XFILE.');
  await expect(reading).toContainText('34, 36, 220');
  await expect(reading).toContainText('8-bit sRGB');
  await expect(reading).toContainText('stripped');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.ttg-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('photo.tiff');
  await expect(details).toContainText('identification field');
  await expect(details).toContainText('This TGA file uses compression or a pixel depth this tool cannot read. Re-save it as an uncompressed 24-bit or 32-bit TGA and try again.');
  await expect(details).toContainText('This file could not be read as a supported image. Choose a valid file in one of the listed formats.');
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

test('tga-to-tiff test fixtures run through the real controls: both origins, TIFF header/tags, 32-bit alpha, width fit', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/tga-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixtureBottom);

  // Defaults (both size fields blank): dimensions unchanged, one ZIP-compressed RGB page,
  // opaque band pixels exact, green top / purple bottom kept in their halves (lower-left origin).
  const full = await convert(page, 'bands-bottom.tiff');
  expect(['II', 'MM']).toContain(full.subarray(0, 2).toString('ascii'));
  expect(full.readUInt16LE(2) === 42 || full.readUInt16BE(2) === 42).toBe(true);
  if (isChromium) expect(full.length).toBe(370);
  const fullSurvey = tiffTags(full);
  expect(fullSurvey.pages).toBe(1);
  expect(fullSurvey.tags.get(256)).toEqual([64]); // ImageWidth
  expect(fullSurvey.tags.get(257)).toEqual([32]); // ImageLength
  expect(fullSurvey.tags.get(258)).toEqual([8, 8, 8]); // BitsPerSample
  expect(fullSurvey.tags.get(259)).toEqual([8]); // Compression: ZIP/Deflate
  expect(fullSurvey.tags.get(262)).toEqual([2]); // Photometric: RGB
  expect(fullSurvey.tags.get(277)).toEqual([3]); // SamplesPerPixel
  expect(fullSurvey.tags.get(279)).toEqual([94]); // StripByteCounts
  expect(fullSurvey.tags.get(317)).toEqual([2]); // Predictor
  expect(fullSurvey.tags.has(338)).toBe(false); // no ExtraSamples for a 24-bit source
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'tiff', width: 64, height: 32, pages: 1, hasAlpha: false });
  expect(await pixel(full, 8, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 24, 8)).toEqual([34, 84, 220, 255]);
  expect(await pixel(full, 40, 8)).toEqual([36, 180, 90, 255]);
  expect(await pixel(full, 40, 24)).toEqual([120, 50, 160, 255]);
  expect(await pixel(full, 56, 8)).toEqual([240, 200, 40, 255]);
  expect(await pixel(full, 0, 0)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 63, 31)).toEqual([240, 200, 40, 255]);

  // Width only: fits proportionally to 32 x 16 px; band-centre pixels unchanged, purple still
  // in the bottom half of the third band, compression/tag shape unchanged.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands-bottom.tiff');
  if (isChromium) expect(fitted.length).toBe(440);
  const fittedSurvey = tiffTags(fitted);
  expect(fittedSurvey.pages).toBe(1);
  expect(fittedSurvey.tags.get(256)).toEqual([32]);
  expect(fittedSurvey.tags.get(257)).toEqual([16]);
  expect(fittedSurvey.tags.get(259)).toEqual([8]); // Compression stays ZIP after resize
  expect(fittedSurvey.tags.get(277)).toEqual([3]);
  expect(fittedSurvey.tags.get(279)).toEqual([163]);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'tiff', width: 32, height: 16, pages: 1, hasAlpha: false });
  expect(await pixel(fitted, 4, 4)).toEqual([220, 36, 34, 255]);
  expect(await pixel(fitted, 12, 4)).toEqual([34, 84, 220, 255]);
  expect(await pixel(fitted, 20, 4)).toEqual([36, 180, 90, 255]);
  expect(await pixel(fitted, 28, 4)).toEqual([240, 200, 40, 255]);
  expect(await pixel(fitted, 20, 12)).toEqual([120, 50, 160, 255]);

  // Upper-left origin copy of the same picture: the decoder honours descriptor bit 5, so the
  // TIFF is the identical file (probe: byte-identical) with green still on top, purple below.
  await page.goto('/image-tools/tga-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixtureTop);
  const topTiff = await convert(page, 'bands-top.tiff');
  if (isChromium) expect(topTiff.length).toBe(370);
  expect(topTiff.equals(full)).toBe(true);
  const topSurvey = tiffTags(topTiff);
  expect(topSurvey.pages).toBe(1);
  expect(topSurvey.tags.get(259)).toEqual([8]);
  expect(topSurvey.tags.get(279)).toEqual([94]);
  await expect(sharp(topTiff).metadata()).resolves.toMatchObject({ format: 'tiff', width: 64, height: 32, pages: 1, hasAlpha: false });
  expect(await pixel(topTiff, 8, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(topTiff, 40, 8)).toEqual([36, 180, 90, 255]);
  expect(await pixel(topTiff, 40, 24)).toEqual([120, 50, 160, 255]);
  expect(await pixel(topTiff, 56, 8)).toEqual([240, 200, 40, 255]);

  // 32-bit TGA: alpha written as a fourth sample, levels 255 / 255 / 128 / 0 exact.
  await page.goto('/image-tools/tga-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixtureAlpha);
  const alphaTiff = await convert(page, 'bands-alpha.tiff');
  if (isChromium) expect(alphaTiff.length).toBe(380);
  const alphaSurvey = tiffTags(alphaTiff);
  expect(alphaSurvey.pages).toBe(1);
  expect(alphaSurvey.tags.get(258)).toEqual([8, 8, 8, 8]); // BitsPerSample
  expect(alphaSurvey.tags.get(259)).toEqual([8]);
  expect(alphaSurvey.tags.get(277)).toEqual([4]); // SamplesPerPixel
  expect(alphaSurvey.tags.get(279)).toEqual([90]);
  expect(alphaSurvey.tags.get(338)).toEqual([2]); // ExtraSamples: unassociated alpha
  await expect(sharp(alphaTiff).metadata()).resolves.toMatchObject({ format: 'tiff', width: 64, height: 32, pages: 1, hasAlpha: true });
  expect(await pixel(alphaTiff, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(alphaTiff, 24, 16)).toEqual([34, 84, 220, 255]);
  expect(await pixel(alphaTiff, 40, 16)).toEqual([36, 180, 90, 128]);
  expect(await pixel(alphaTiff, 56, 16)).toEqual([0, 0, 0, 0]);

  // Alpha fitted: Width 32 keeps the same alpha levels at the new band centres.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const alphaFitted = await convert(page, 'bands-alpha.tiff');
  if (isChromium) expect(alphaFitted.length).toBe(386);
  const alphaFittedSurvey = tiffTags(alphaFitted);
  expect(alphaFittedSurvey.pages).toBe(1);
  expect(alphaFittedSurvey.tags.get(259)).toEqual([8]);
  expect(alphaFittedSurvey.tags.get(279)).toEqual([96]);
  await expect(sharp(alphaFitted).metadata()).resolves.toMatchObject({ format: 'tiff', width: 32, height: 16, pages: 1, hasAlpha: true });
  expect(await pixel(alphaFitted, 4, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(alphaFitted, 12, 8)).toEqual([34, 84, 220, 255]);
  expect(await pixel(alphaFitted, 20, 8)).toEqual([36, 180, 90, 128]);
  expect(await pixel(alphaFitted, 28, 8)).toEqual([0, 0, 0, 0]);

  // The "settings" refusal (Width/Height not a whole number in 1-4,096), the encode, timeout
  // and worker-start refusals are quoted in the landing details but not replayed live: the
  // sibling specs reach no verified control path for them, so they are dropped here rather
  // than guessed at. Running with no file selected is likewise UI-unreachable: the run
  // button sits in the generic workspace, hidden until a file is chosen (asserted below).
  await page.goto('/app/tga-to-tiff/');
  await expect(runButton(page)).toBeHidden();
});

test('tga-to-tiff refusals: non-TGA bytes, a truncated TGA, a footerless RLE TGA and an over-cap TGA are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Non-TGA bytes named .tga are refused as unreadable, not converted.
  await page.goto('/image-tools/tga-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.tga', mimeType: 'image/x-tga', buffer: Buffer.from('not a tga, just text........') });
  await runButton(page).click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 120_000 });
  await expect(invalidError).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // A footerless TGA truncated inside its pixel rows fails the exact-length header check and
  // is classified TGA-like, so it gets the tgaVariant message, not a partial conversion.
  await page.goto('/image-tools/tga-to-tiff/');
  const truncated = (await readFile(fixtureBottom)).subarray(0, 100);
  await page.locator('input[type=file]').setInputFiles({ name: 'truncated.tga', mimeType: 'image/x-tga', buffer: Buffer.from(truncated) });
  await runButton(page).click();
  const truncatedError = page.getByRole('alert');
  await expect(truncatedError).toBeVisible({ timeout: 120_000 });
  await expect(truncatedError).toHaveText(
    'This TGA file uses compression or a pixel depth this tool cannot read. Re-save it as an uncompressed 24-bit or 32-bit TGA and try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // A footerless run-length-encoded (type 10) TGA fails the header gate the same way, even
  // though the underlying decoder can read RLE (probe): the gate runs before any read.
  await page.goto('/image-tools/tga-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'rle.tga', mimeType: 'image/x-tga', buffer: rleTga() });
  await runButton(page).click();
  const rleError = page.getByRole('alert');
  await expect(rleError).toBeVisible({ timeout: 120_000 });
  await expect(rleError).toHaveText(
    'This TGA file uses compression or a pixel depth this tool cannot read. Re-save it as an uncompressed 24-bit or 32-bit TGA and try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // A footerless TGA over the 4,096 px side cap fails identifyTga's width rule while still
  // classifying as TGA-like (<= 8192), so it gets the tgaVariant message. (With a footer it
  // would pass the gate and stop at the dimension check instead — see landing details.)
  await page.goto('/image-tools/tga-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.tga', mimeType: 'image/x-tga', buffer: wideTga() });
  await runButton(page).click();
  const wideError = page.getByRole('alert');
  await expect(wideError).toBeVisible({ timeout: 120_000 });
  await expect(wideError).toHaveText(
    /This TGA file uses compression or a pixel depth this tool cannot read|exceeds the dimension or frame limits/,
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);
});

test('tga-to-tiff landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/tga-to-tiff/');
    await expectPublicGuide(page);
    await expect(page.locator('.ttg-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for tga-to-tiff stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/tga-to-tiff/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ttg-steps')).toHaveCount(0);
});
