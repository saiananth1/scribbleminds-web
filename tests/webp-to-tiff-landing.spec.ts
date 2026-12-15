import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (tests/fixtures/examples/webp-to-tiff/*.webp, built by
// .scratch/webp-to-tiff-probe/probe.mjs with sharp from raw bands; 64 x 32 px in four 16 px bands
// red (220, 36, 34), blue (34, 84, 220), green top / purple (120, 50, 160) bottom, amber
// (240, 200, 40) unless noted):
//  - bands-lossless.webp: 94-byte lossless WebP, opaque (no alpha channel).
//  - bands-lossy.webp: 138-byte lossy WebP (quality 90) of the same bands; decoded blue is
//    34, 85, 220 and the band-boundary pixel (40, 16) is 89, 72, 132.
//  - bands-alpha.webp: 78-byte lossless WebP with alpha 255, 255, 128, 0 across the bands
//    (last band RGB 0, 0, 0).
//  - animated.webp: 240-byte lossless animated WebP, 2 full-size opaque frames (delays 120/240 ms,
//    loop 0). Frame 1 is the bands above; frame 2 is 12, 34, 56 / 78, 90, 12 / 34, 56, 78 /
//    90, 80, 70 bands, so first-frame output is distinguishable at every sampled pixel.
//
// The probe (.scratch/webp-to-tiff-probe/probe.mjs + probe49.mjs) mirrors
// src/tools/image/image-codecs.ts with the repo Magick WASM x86 build (identify: RIFF + WEBP at
// bytes 8-11; readImages for webp: frameCount unset so every frame is read, validateFrames on ping
// and read, coalesce() for multi-frame input, autoOrient, ICC-to-sRGB, strip, depth 8; still-branch
// convert() writes images[0] only even for animated input, fit-inside Lanczos resize; TIFF encode
// sets CompressionMethod.Zip only):
//  - bands-lossless.webp blank size -> 370-byte TIFF, 64 x 32, 1 page: Compression 8, Predictor 2,
//    BitsPerSample 8/8/8, SamplesPerPixel 3, Photometric 2, no ExtraSamples, strip 94 bytes; every
//    pixel exact vs the sharp-decoded mirror (max channel diff 0). Width 32 -> 32 x 16, 440 bytes,
//    strip 163, band centres exact.
//  - bands-lossy.webp -> 688 bytes, strip 411, three samples; TIFF pixels equal the sharp-decoded
//    lossy pixels channel for channel (max diff 0 vs sharp decode), i.e. no further loss.
//  - bands-alpha.webp -> 380 bytes, strip 90, SamplesPerPixel 4, BitsPerSample 8/8/8/8,
//    ExtraSamples 2 (unassociated alpha), alpha 255/255/128/0 exact; Width 32 -> 386 bytes,
//    strip 96, alpha centres exact.
//  - animated.webp -> 370 bytes, 1 page, strip 94, three samples: pixels equal frame 1 exactly
//    (max diff 0) and differ from frame 2 in 6,144 of 8,192 channels; Width 32 -> 440 bytes,
//    strip 163, frame-1 centres exact. In the probe the animated TIFF is byte-identical to the
//    still lossless TIFF above (0 differing bytes).
//  - Probe refusals: non-WebP text and a RIFF-not-WEBP file throw at the Magick read; a lossless
//    WebP cut to 40 bytes throws InsufficientImageDataInFile; a complete 4,097 px-wide WebP pings
//    and then throws 'dimensions' at the frame check; 49 distinct frames ping as 49 frames, which
//    the >48 frame check rejects before any write (probe49.mjs).
//
// Browser-equality note: the Node probe does not by itself prove the in-browser Worker writes
// byte-identical output, so no stored expected TIFF is compared byte-for-byte. The
// desktop-chromium project asserts byte length strictly (370 / 440 / 688 / 380 / 386, the same
// Chromium-strict treatment of encoded length as bmp-to-tiff-landing.spec.ts); every project
// asserts TIFF header, directory tags, format, dimensions and exact pixels. Decoding/encoding
// here is the Magick WASM worker, not a native browser WebP decoder, createImageBitmap or canvas,
// so native WebP support differences between Chromium and WebKit should not change the pixels.
const fixtureLossless = fileURLToPath(new URL('./fixtures/examples/webp-to-tiff/bands-lossless.webp', import.meta.url));
const fixtureLossy = fileURLToPath(new URL('./fixtures/examples/webp-to-tiff/bands-lossy.webp', import.meta.url));
const fixtureAlpha = fileURLToPath(new URL('./fixtures/examples/webp-to-tiff/bands-alpha.webp', import.meta.url));
const fixtureAnimated = fileURLToPath(new URL('./fixtures/examples/webp-to-tiff/animated.webp', import.meta.url));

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

// This slug is a BrowserWorkflow tool (workflow 'browser'), so the run button carries
// data-run labelled "Convert WebP to TIFF"; [data-wb-run] is the WorkbenchWorkflow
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

test('webp-to-tiff landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/webp-to-tiff/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/webp-to-tiff\/$/);
  await expect(page.getByRole('heading', { name: 'Convert WebP to TIFF', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'animation-first-frame', 'zip-alpha-lossy', 'webp-decoding', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.wtt-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // Fixtures: RIFF/WEBP signatures, sizes and sharp-decoded pages/pixels (sharp decodes WebP here).
  const lossless = await readFile(fixtureLossless);
  expect(lossless.length).toBe(94);
  expect(lossless.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(lossless.subarray(8, 12).toString('ascii')).toBe('WEBP');
  await expect(sharp(lossless).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: false });
  expect(await pixel(lossless, 40, 24)).toEqual([120, 50, 160, 255]);
  const lossy = await readFile(fixtureLossy);
  expect(lossy.length).toBe(138);
  expect(lossy.subarray(8, 12).toString('ascii')).toBe('WEBP');
  await expect(sharp(lossy).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: false });
  expect(await pixel(lossy, 24, 8)).toEqual([34, 85, 220, 255]);
  const alpha = await readFile(fixtureAlpha);
  expect(alpha.length).toBe(78);
  await expect(sharp(alpha).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expect(await pixel(alpha, 40, 16)).toEqual([36, 180, 90, 128]);
  const animated = await readFile(fixtureAnimated);
  expect(animated.length).toBe(240);
  await expect(sharp(animated).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, pages: 2 });
  expect(await pixel(animated, 8, 8, 0)).toEqual([220, 36, 34, 255]);
  expect(await pixel(animated, 8, 8, 1)).toEqual([12, 34, 56, 255]);

  // Steps quote the real controls; there is no quality slider for TIFF output.
  const steps = page.locator('.wtt-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose WebP');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('no quality slider');
  await expect(steps).toContainText('Convert WebP to TIFF');
  await expect(steps).toContainText('photo.tiff');

  // Worked example carries the probe-verified dimensions, bytes, pixels and TIFF tags.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('64 × 32');
  await expect(worked).toContainText('94 B');
  await expect(worked).toContainText('370 B');
  await expect(worked).toContainText('220, 36, 34');
  await expect(worked).toContainText('120, 50, 160');
  await expect(worked).toContainText('Width to 32');
  await expect(worked).toContainText('32 × 16');
  await expect(worked).toContainText('440 B');
  await expect(worked).toContainText('Compression 8');
  await expect(worked).toContainText('Predictor 2');
  await expect(worked).toContainText('SamplesPerPixel 3');
  await expect(worked).toContainText('94 bytes');

  // Animation section: first displayed frame only, 2-frame proof, whole-animation caps.
  const animation = page.locator('section[aria-labelledby="animation-first-frame"]');
  await expect(animation).toContainText('240 B');
  await expect(animation).toContainText('12, 34, 56');
  await expect(animation).toContainText('6,144');
  await expect(animation).toContainText('byte-identical');
  await expect(animation).toContainText('48 frames');
  await expect(animation.locator('a[href="/image-tools/webp-to-gif/"]')).toBeVisible();

  // ZIP/alpha/lossy section: ZIP with no quality choice, opaque 3-sample, partial alpha kept, lossy inherited.
  const zipAlphaLossy = page.locator('section[aria-labelledby="zip-alpha-lossy"]');
  await expect(zipAlphaLossy).toContainText('ZIP');
  await expect(zipAlphaLossy).toContainText('no quality');
  await expect(zipAlphaLossy).toContainText('three samples');
  await expect(zipAlphaLossy).toContainText('four samples per pixel');
  await expect(zipAlphaLossy).toContainText('alpha 128');
  await expect(zipAlphaLossy).toContainText('78 B');
  await expect(zipAlphaLossy).toContainText('380 B');
  await expect(zipAlphaLossy).toContainText('138 B');
  await expect(zipAlphaLossy).toContainText('688 B');
  await expect(zipAlphaLossy).toContainText('34, 85, 220');
  await expect(zipAlphaLossy).toContainText('single page');
  await expect(zipAlphaLossy.locator('a[href="/image-tools/webp-to-png/"]')).toBeVisible();

  // Decoding section: RIFF/WEBP check, truncated probe, 8-bit sRGB normalization.
  const decoding = page.locator('section[aria-labelledby="webp-decoding"]');
  await expect(decoding).toContainText('RIFF');
  await expect(decoding).toContainText('40 bytes');
  await expect(decoding).toContainText('8-bit sRGB');
  await expect(decoding).toContainText('stripped');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.wtt-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('48 frames');
  await expect(details).toContainText('12 million pixels');
  await expect(details).toContainText('photo.tiff');
  await expect(details).toContainText('This file could not be read as a supported image. Choose a valid file in one of the listed formats.');
  await expect(details).toContainText('This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.');
  await expect(details).toContainText('Only 8-bit RGB or RGBA TIFF files are supported. Convert this file to 8-bit RGB first and try again.');
  await expect(details).toContainText('This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.');
  await expect(details).toContainText('Check the image settings and try again.');
  await expect(details).toContainText('The requested image could not be encoded. Try a smaller image or another output format.');
  await expect(details).toContainText('Processing took too long on this device. Try a smaller image or fewer frames.');
  await expect(details).toContainText('The image processor could not start. Reload the page or try a current browser.');

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity.length).toBeGreaterThan(0);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('webp-to-tiff test fixtures run through the real controls: TIFF header/tags, lossless/lossy/alpha, animated first frame, width fit', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/webp-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixtureLossless);

  // Defaults (both size fields blank): dimensions unchanged, one ZIP-compressed RGB page,
  // band pixels exact incl. green top / purple bottom of the third band.
  const full = await convert(page, 'bands-lossless.tiff');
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
  expect(fullSurvey.tags.has(338)).toBe(false); // no ExtraSamples for an opaque source
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'tiff', width: 64, height: 32, pages: 1, hasAlpha: false });
  expect(await pixel(full, 8, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 24, 8)).toEqual([34, 84, 220, 255]);
  expect(await pixel(full, 40, 8)).toEqual([36, 180, 90, 255]);
  expect(await pixel(full, 40, 24)).toEqual([120, 50, 160, 255]);
  expect(await pixel(full, 56, 8)).toEqual([240, 200, 40, 255]);
  expect(await pixel(full, 0, 0)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 63, 31)).toEqual([240, 200, 40, 255]);

  // Width only: fits proportionally to 32 x 16 px; band-centre pixels unchanged.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands-lossless.tiff');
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

  // Lossy source: TIFF inherits the lossy decode exactly (no second lossy step).
  await page.goto('/image-tools/webp-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixtureLossy);
  const lossyTiff = await convert(page, 'bands-lossy.tiff');
  if (isChromium) expect(lossyTiff.length).toBe(688);
  const lossySurvey = tiffTags(lossyTiff);
  expect(lossySurvey.pages).toBe(1);
  expect(lossySurvey.tags.get(259)).toEqual([8]);
  expect(lossySurvey.tags.get(277)).toEqual([3]);
  expect(lossySurvey.tags.get(279)).toEqual([411]);
  expect(lossySurvey.tags.has(338)).toBe(false);
  await expect(sharp(lossyTiff).metadata()).resolves.toMatchObject({ format: 'tiff', width: 64, height: 32, pages: 1, hasAlpha: false });
  expect(await pixel(lossyTiff, 8, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(lossyTiff, 24, 8)).toEqual([34, 85, 220, 255]);
  expect(await pixel(lossyTiff, 40, 16)).toEqual([89, 72, 132, 255]);
  expect(await pixel(lossyTiff, 56, 8)).toEqual([240, 199, 40, 255]);

  // Alpha source: alpha written as a fourth sample, partial level 128 exact.
  await page.goto('/image-tools/webp-to-tiff/');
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

  // Animated source: first displayed frame only. Pixels equal frame 1 and not frame 2,
  // one page, opaque three-sample shape; fitted keeps frame-1 centres.
  await page.goto('/image-tools/webp-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixtureAnimated);
  const animTiff = await convert(page, 'animated.tiff');
  if (isChromium) expect(animTiff.length).toBe(370);
  const animSurvey = tiffTags(animTiff);
  expect(animSurvey.pages).toBe(1);
  expect(animSurvey.tags.get(256)).toEqual([64]);
  expect(animSurvey.tags.get(257)).toEqual([32]);
  expect(animSurvey.tags.get(259)).toEqual([8]);
  expect(animSurvey.tags.get(277)).toEqual([3]);
  expect(animSurvey.tags.get(279)).toEqual([94]);
  expect(animSurvey.tags.has(338)).toBe(false);
  await expect(sharp(animTiff).metadata()).resolves.toMatchObject({ format: 'tiff', width: 64, height: 32, pages: 1, hasAlpha: false });
  expect(await pixel(animTiff, 8, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(animTiff, 24, 8)).toEqual([34, 84, 220, 255]);
  expect(await pixel(animTiff, 40, 8)).toEqual([36, 180, 90, 255]);
  expect(await pixel(animTiff, 40, 24)).toEqual([120, 50, 160, 255]);
  expect(await pixel(animTiff, 56, 8)).toEqual([240, 200, 40, 255]);
  expect(await pixel(animTiff, 8, 8)).not.toEqual([12, 34, 56, 255]); // frame-2 band 1 absent
  expect(await pixel(animTiff, 24, 8)).not.toEqual([78, 90, 12, 255]); // frame-2 band 2 absent
  expect(await pixel(animTiff, 56, 8)).not.toEqual([90, 80, 70, 255]); // frame-2 band 4 absent

  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const animFitted = await convert(page, 'animated.tiff');
  if (isChromium) expect(animFitted.length).toBe(440);
  const animFittedSurvey = tiffTags(animFitted);
  expect(animFittedSurvey.pages).toBe(1);
  expect(animFittedSurvey.tags.get(279)).toEqual([163]);
  await expect(sharp(animFitted).metadata()).resolves.toMatchObject({ format: 'tiff', width: 32, height: 16, pages: 1, hasAlpha: false });
  expect(await pixel(animFitted, 4, 4)).toEqual([220, 36, 34, 255]);
  expect(await pixel(animFitted, 12, 4)).toEqual([34, 84, 220, 255]);
  expect(await pixel(animFitted, 20, 4)).toEqual([36, 180, 90, 255]);
  expect(await pixel(animFitted, 28, 4)).toEqual([240, 200, 40, 255]);

  // The "settings" refusal (Width/Height not a whole number in 1-4,096), the encode, timeout
  // and worker-start refusals are quoted in the landing details but not replayed live: the
  // sibling specs reach no verified control path for them, so they are dropped here rather
  // than guessed at. Running with no file selected is likewise UI-unreachable: the run
  // button sits in the generic workspace, hidden until a file is chosen (asserted below).
  await page.goto('/app/webp-to-tiff/');
  await expect(runButton(page)).toBeHidden();
});

test('webp-to-tiff refusals: non-WebP bytes, a truncated WebP and an over-cap WebP are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Non-WebP bytes named .webp are refused as unreadable, not converted.
  await page.goto('/image-tools/webp-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.webp', mimeType: 'image/webp', buffer: Buffer.from('not a webp, just text........') });
  await runButton(page).click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 120_000 });
  await expect(invalidError).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // A WebP truncated inside its picture data passes the RIFF/WEBP header check but is
  // refused by the decoder the same way, not partially converted.
  await page.goto('/image-tools/webp-to-tiff/');
  const truncated = (await readFile(fixtureLossless)).subarray(0, 40);
  await page.locator('input[type=file]').setInputFiles({ name: 'truncated.webp', mimeType: 'image/webp', buffer: Buffer.from(truncated) });
  await runButton(page).click();
  const truncatedError = page.getByRole('alert');
  await expect(truncatedError).toBeVisible({ timeout: 120_000 });
  await expect(truncatedError).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // A WebP over the 4,096 px side cap is refused with no download. In the probe the ping
  // succeeded and the dimension check threw 'dimensions'; the browser worker also sets a
  // 4,096 px resource limit, which classifies as dimensions too — accept either refusal
  // wording rather than pinning one path.
  await page.goto('/image-tools/webp-to-tiff/');
  const wide = await sharp(Buffer.alloc(4097 * 4 * 3, 255), { raw: { width: 4097, height: 4, channels: 3 } }).webp({ lossless: true }).toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.webp', mimeType: 'image/webp', buffer: wide });
  await runButton(page).click();
  const wideError = page.getByRole('alert');
  await expect(wideError).toBeVisible({ timeout: 120_000 });
  await expect(wideError).toHaveText(
    /exceeds the dimension or frame limits|could not be read as a supported image/,
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);
});

test('webp-to-tiff landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/webp-to-tiff/');
    await expectPublicGuide(page);
    await expect(page.locator('.wtt-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for webp-to-tiff stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/webp-to-tiff/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.wtt-steps')).toHaveCount(0);
});
