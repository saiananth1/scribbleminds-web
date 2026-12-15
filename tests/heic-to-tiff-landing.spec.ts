import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture (tests/fixtures/examples/heic-to-tiff/still.heic, copied byte-for-byte from
// tests/fixtures/image-tools/still.heic): 48 × 24 px, 514 bytes, major brand "heic",
// 8-bit sRGB, no ICC profile and no alpha. sharp reads its metadata in Node but cannot
// decode HEVC pixel data here (no libde265), so fixture pixels are asserted on the TIFF
// output instead — the values the probe measured from the decoded HEIC.
// The probe (.scratch/heic-to-tiff-probe/probe.mjs) mirrors src/tools/image/image-codecs.ts
// with the repo Magick WASM x86 build (readImages: frameCount 1, auto-orient, sRGB handling,
// strip, depth 8; prepareOutput for tiff sets CompressionMethod.Zip only, no quality or
// alpha removal): blank size → 48 × 24 px TIFF, 342 bytes, one page, whole decoded pixel
// buffer identical to the HEIC mirror; Width 24 → 24 × 12 px TIFF, 340 bytes. Probe TIFF
// tags: Compression 8 (ZIP/Deflate), Predictor 2, BitsPerSample 8/8/8, SamplesPerPixel 3,
// Photometric 2 (RGB), no ExtraSamples tag (338 absent), single strip of 66 bytes. The same
// probe converted the 4032 × 3024 phone-size HEIC (EXIF+ICC present) to a 7,872,658-byte
// single-page TIFF with Compression 8 and SamplesPerPixel 3.
//
// Browser-equality note: the Node probe does not by itself prove the in-browser Worker
// writes byte-identical output, so no stored expected TIFF is compared byte-for-byte.
// The desktop-chromium project asserts byte length strictly (342 / 340, the same
// Chromium-strict treatment of encoded length as avif-to-tiff-landing.spec.ts); every
// project asserts TIFF header, directory tags, format, dimensions and exact pixels.
// Decoding/encoding here is the Magick WASM worker (image-worker.ts), not a native
// browser HEIC decoder, createImageBitmap or canvas, so native HEIC support differences
// between Chromium and WebKit should not change the decoded pixels.
const fixtureHeic = fileURLToPath(new URL('./fixtures/examples/heic-to-tiff/still.heic', import.meta.url));
const sourceHeic = fileURLToPath(new URL('./fixtures/image-tools/still.heic', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

// Natural RGB triplets — no ensureAlpha, so no synthetic 4th channel is asserted.
async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + info.channels)];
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
// data-run labelled "Convert HEIC to TIFF"; [data-wb-run] is the WorkbenchWorkflow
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

test('heic-to-tiff landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/heic-to-tiff/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/heic-to-tiff\/$/);
  await expect(page.getByRole('heading', { name: 'Convert HEIC to TIFF', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'zip-and-samples', 'primary-photo-decoding', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.hct-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // The test fixture really is the copied 514-byte still HEIC: brand, size, no alpha, no ICC.
  // (sharp cannot decode HEVC pixels in Node here; TIFF pixels below carry the exact values.)
  const fixture = await readFile(fixtureHeic);
  expect(fixture.equals(await readFile(sourceHeic))).toBe(true);
  expect(fixture.length).toBe(514);
  expect(fixture.subarray(8, 12).toString('ascii')).toBe('heic');
  await expect(sharp(fixture).metadata()).resolves.toMatchObject({
    format: 'heif', mediaType: 'image/heic', width: 48, height: 24, hasAlpha: false, hasProfile: false,
  });

  // Steps quote the real controls; there is no quality slider for TIFF output.
  const steps = page.locator('.hct-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose HEIC');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('no quality slider');
  await expect(steps).toContainText('Convert HEIC to TIFF');
  await expect(steps).toContainText('photo.tiff');

  // Worked example carries the probe-verified dimensions, bytes, pixels and TIFF tags.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('48 × 24');
  await expect(worked).toContainText('514 B');
  await expect(worked).toContainText('342 B');
  await expect(worked).toContainText('219, 35, 35');
  await expect(worked).toContainText('255, 255, 255');
  await expect(worked).toContainText('Width to 24');
  await expect(worked).toContainText('24 × 12');
  await expect(worked).toContainText('340 B');
  await expect(worked).toContainText('Compression 8');
  await expect(worked).toContainText('Predictor 2');
  await expect(worked).toContainText('SamplesPerPixel 3');
  await expect(worked).toContainText('no ExtraSamples');
  await expect(worked).toContainText('66 bytes');

  // ZIP/samples section: Zip compression with no quality choice, three samples and no alpha
  // added for this opaque source, one page from the primary photo, phone-size probe bytes.
  const zipSamples = page.locator('section[aria-labelledby="zip-and-samples"]');
  await expect(zipSamples).toContainText('ZIP');
  await expect(zipSamples).toContainText('no quality');
  await expect(zipSamples).toContainText('three samples per pixel');
  await expect(zipSamples).toContainText('no ExtraSamples');
  await expect(zipSamples).toContainText('7,872,658');
  await expect(zipSamples).toContainText('single page');
  await expect(zipSamples).toContainText('primary photo is exported');
  await expect(zipSamples.locator('a[href="/image-tools/heic-to-png/"]')).toBeVisible();

  // Decode section: primary-only 8-bit sRGB normalization, orientation applied, sequences refused.
  const decode = page.locator('section[aria-labelledby="primary-photo-decoding"]');
  await expect(decode).toContainText('8-bit sRGB');
  await expect(decode).toContainText('orientation');
  await expect(decode).toContainText('avis');
  await expect(decode).toContainText('before any decoding');
  await expect(decode).toContainText('refused rather than reduced to a first frame');
  await expect(decode).toContainText('hevm');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.hct-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('photo.tiff');
  await expect(details).toContainText('Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.');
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

test('heic-to-tiff test fixture runs through the real controls: TIFF header/tags, dimensions, exact RGB pixels, width fit', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/heic-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixtureHeic);

  // Defaults (both size fields blank): dimensions unchanged, one ZIP-compressed RGB page,
  // no alpha sample, sampled pixels exact against the decoded HEIC probe values.
  const full = await convert(page, 'still.tiff');
  // TIFF header: "II" + 42 (little-endian) or "MM" + 42 (big-endian).
  expect(['II', 'MM']).toContain(full.subarray(0, 2).toString('ascii'));
  expect(full.readUInt16LE(2) === 42 || full.readUInt16BE(2) === 42).toBe(true);
  if (isChromium) {
    // Strict on Chromium only (see browser-equality note above): exact probe byte length.
    expect(full.length).toBe(342);
  }
  const fullSurvey = tiffTags(full);
  expect(fullSurvey.pages).toBe(1);
  expect(fullSurvey.tags.get(256)).toEqual([48]); // ImageWidth
  expect(fullSurvey.tags.get(257)).toEqual([24]); // ImageLength
  expect(fullSurvey.tags.get(258)).toEqual([8, 8, 8]); // BitsPerSample
  expect(fullSurvey.tags.get(259)).toEqual([8]); // Compression: ZIP/Deflate
  expect(fullSurvey.tags.get(262)).toEqual([2]); // Photometric: RGB
  expect(fullSurvey.tags.get(277)).toEqual([3]); // SamplesPerPixel — no alpha in this source
  expect(fullSurvey.tags.get(317)).toEqual([2]); // Predictor
  expect(fullSurvey.tags.get(279)).toEqual([66]); // StripByteCounts
  expect(fullSurvey.tags.has(338)).toBe(false); // ExtraSamples absent for an opaque RGB picture
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'tiff', width: 48, height: 24, pages: 1, hasAlpha: false });
  expect(await pixel(full, 8, 12)).toEqual([219, 35, 35]);
  expect(await pixel(full, 40, 12)).toEqual([255, 255, 255]);
  expect(await pixel(full, 0, 0)).toEqual([219, 35, 35]);
  expect(await pixel(full, 47, 23)).toEqual([255, 255, 255]);

  // Width only: fits proportionally to 24 × 12 px; sampled pixels unchanged, tags stay ZIP/RGB.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('24');
  const fitted = await convert(page, 'still.tiff');
  if (isChromium) expect(fitted.length).toBe(340);
  const fittedSurvey = tiffTags(fitted);
  expect(fittedSurvey.pages).toBe(1);
  expect(fittedSurvey.tags.get(256)).toEqual([24]);
  expect(fittedSurvey.tags.get(257)).toEqual([12]);
  expect(fittedSurvey.tags.get(259)).toEqual([8]); // Compression stays ZIP after resize
  expect(fittedSurvey.tags.get(277)).toEqual([3]);
  expect(fittedSurvey.tags.has(338)).toBe(false);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'tiff', width: 24, height: 12, pages: 1, hasAlpha: false });
  expect(await pixel(fitted, 4, 6)).toEqual([219, 35, 35]);
  expect(await pixel(fitted, 20, 6)).toEqual([255, 255, 255]);
});

test('heic-to-tiff refusals: non-HEIC bytes and an avis sequence are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // A non-HEIC named .heic is refused as unreadable, not converted.
  await page.goto('/image-tools/heic-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.heic', mimeType: 'image/heic', buffer: Buffer.from('not a heic') });
  await runButton(page).click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 120_000 });
  await expect(invalidError).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // An avis major brand is refused with the still-only message before any decoding:
  // an HEVC sequence is not reduced to its first frame by this tool.
  const sequence = Buffer.from(await readFile(fixtureHeic));
  sequence.write('avis', 8, 'ascii'); // major brand in the ftyp box read by the identifier
  await page.goto('/image-tools/heic-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sequence.heic',
    mimeType: 'image/heic',
    buffer: sequence,
  });
  await runButton(page).click();
  const sequenceError = page.getByRole('alert');
  await expect(sequenceError).toBeVisible({ timeout: 120_000 });
  await expect(sequenceError).toHaveText(
    'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run
  // button sits inside the generic workspace, which stays hidden until a file is
  // chosen, so the workflow's minimum-files guard is UI-unreachable here and no
  // live no-file assertion is made (the landing quotes only reachable refusals).
  await page.goto('/app/heic-to-tiff/');
  await expect(runButton(page)).toBeHidden();
});

test('heic-to-tiff landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/heic-to-tiff/');
    await expectPublicGuide(page);
    await expect(page.locator('.hct-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for heic-to-tiff stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/heic-to-tiff/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hct-steps')).toHaveCount(0);
});
