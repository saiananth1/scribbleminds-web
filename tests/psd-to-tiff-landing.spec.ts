import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture (tests/fixtures/examples/psd-to-tiff/layers.psd): 48 x 24 px, 908 bytes, byte-identical
// to the suite fixture tests/fixtures/image-tools/layers.psd (asserted below; copied here as the
// test asset for this pair and never served). Header: '8BPS', version 1, 4 channels, height 24,
// width 48, depth 8, colour mode 3 (RGB) — passes the identify() gate in image-codecs.ts.
// Read without a frame limit it holds two images: frame 0, the saved composite (opaque
// 220, 35, 35 on the left half, 0, 0, 0, 0 on the right), and frame 1, layer "L1" alone
// (the opposite halves). The tool path reads frameCount 1, i.e. the composite only.
// Sharp cannot decode PSD in this environment, so source pixels are pinned by the hand-checked
// header plus the sharp-decoded TIFF outputs in the probe and the live replay below.
//
// The probe (.scratch/psd-to-tiff-probe/probe.mjs) mirrors src/tools/image/image-codecs.ts
// with the repo Magick WASM x86 build (identify: '8BPS' + version 1 + depth 8 + mode 3;
// readImages: frameCount 1, ping + dimension checks, autoOrient, ICC-to-sRGB, strip, depth 8;
// fit-inside Lanczos resize; prepareOutput for tiff sets CompressionMethod.Zip only, no quality
// or alpha removal): layers.psd blank size -> 48 x 24 px TIFF, 346 bytes, one page,
// Compression 8, Predictor 2, BitsPerSample 8/8/8/8, SamplesPerPixel 4, Photometric 2,
// ExtraSamples 2, strip 56 bytes, pixels exact (red 220, 35, 35, 255 left, 0, 0, 0, 0 right);
// Width 24 -> 24 x 12 px, 334 bytes, strip 43, interior pixels exact, resized edge at
// (11, 6) alpha 241 and (12, 6) alpha 14. Header variants probed against identify(): depth 16,
// CMYK colour mode and PSB version 2 all fail the gate (psdVariant message); a copy truncated
// to its first 200 bytes keeps an intact header but fails the decoder decompression read
// (UnableToDecompressImage), which the worker maps to psdVariant for PSD input; a header width
// of 4097 stops at ping (WidthOrHeightExceedsLimit under the worker resource limits) and is
// reported as the dimensions message.
//
// Browser-equality note: the Node probe does not by itself prove the in-browser Worker
// writes byte-identical output, so no stored expected TIFF is compared byte-for-byte.
// The desktop-chromium project asserts byte length strictly (346 / 334, the same
// Chromium-strict treatment of encoded length as bmp-to-tiff-landing.spec.ts);
// every project asserts TIFF header, directory tags, format, dimensions and exact pixels.
// Decoding/encoding here is the Magick WASM worker, not a native browser PSD decoder,
// so native PSD support differences between Chromium and WebKit should not change
// the decoded pixels.
const fixturePsd = fileURLToPath(new URL('./fixtures/examples/psd-to-tiff/layers.psd', import.meta.url));
const suitePsd = fileURLToPath(new URL('./fixtures/image-tools/layers.psd', import.meta.url));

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
// data-run labelled "Convert PSD to TIFF"; [data-wb-run] is the WorkbenchWorkflow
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

test('psd-to-tiff landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/psd-to-tiff/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/psd-to-tiff\/$/);
  await expect(page.getByRole('heading', { name: 'Convert PSD to TIFF', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'zip-composite', 'reading-psd', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.ptt-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // Fixture provenance: byte-identical to the suite PSD, with the 8BPS v1 / 8-bit RGB header
  // the identify() gate requires (sharp has no PSD decoder here, so source pixels are asserted
  // through the converted TIFFs in the live replay, not by decoding PSD again).
  const psd = await readFile(fixturePsd);
  expect(psd.equals(await readFile(suitePsd))).toBe(true);
  expect(psd.length).toBe(908);
  const header = new DataView(psd.buffer, psd.byteOffset, psd.byteLength);
  expect(psd.subarray(0, 4).toString('ascii')).toBe('8BPS');
  expect(header.getUint16(4)).toBe(1); // version 1: PSD, not PSB
  expect(header.getUint16(12)).toBe(4); // channels
  expect(header.getUint32(14)).toBe(24); // height
  expect(header.getUint32(18)).toBe(48); // width
  expect(header.getUint16(22)).toBe(8); // depth
  expect(header.getUint16(24)).toBe(3); // colour mode: RGB

  // Steps quote the real controls; there is no quality slider for TIFF output.
  const steps = page.locator('.ptt-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose PSD');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('no quality slider');
  await expect(steps).toContainText('Convert PSD to TIFF');
  await expect(steps).toContainText('photo.tiff');

  // Worked example carries the probe-verified dimensions, bytes, pixels and TIFF tags,
  // and states the composite-vs-layer truth bounded to this fixture.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('48 × 24');
  await expect(worked).toContainText('908 B');
  await expect(worked).toContainText('346 B');
  await expect(worked).toContainText('220, 35, 35, 255');
  await expect(worked).toContainText('0, 0, 0, 0');
  await expect(worked).toContainText('layer, L1');
  await expect(worked).toContainText('Width to 24');
  await expect(worked).toContainText('24 × 12');
  await expect(worked).toContainText('334 B');
  await expect(worked).toContainText('alpha 241');
  await expect(worked).toContainText('Compression 8');
  await expect(worked).toContainText('Predictor 2');
  await expect(worked).toContainText('SamplesPerPixel 4');
  await expect(worked).toContainText('ExtraSamples 2');
  await expect(worked).toContainText('56 bytes');

  // ZIP/composite section: ZIP with no quality choice, one page from the composite,
  // alpha kept as a fourth sample, sibling PNG link for web display.
  const zipComposite = page.locator('section[aria-labelledby="zip-composite"]');
  await expect(zipComposite).toContainText('ZIP');
  await expect(zipComposite).toContainText('no quality');
  await expect(zipComposite).toContainText('single page');
  await expect(zipComposite).toContainText('four samples per pixel');
  await expect(zipComposite).toContainText('stays transparent');
  await expect(zipComposite.locator('a[href="/image-tools/psd-to-png/"]')).toBeVisible();

  // Reading section: 8BPS v1/8-bit/RGB gate, then 8-bit sRGB normalization of the composite.
  const reading = page.locator('section[aria-labelledby="reading-psd"]');
  await expect(reading).toContainText('8BPS');
  await expect(reading).toContainText('version 1');
  await expect(reading).toContainText('8-bit sRGB');
  await expect(reading).toContainText('stripped');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.ptt-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('photo.tiff');
  await expect(details).toContainText('This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.');
  await expect(details).toContainText('This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.');
  await expect(details).toContainText('Check the image settings and try again.');
  await expect(details).toContainText('The requested image could not be encoded. Try a smaller image or another output format.');
  await expect(details).toContainText('Processing took too long on this device. Try a smaller image or fewer frames.');
  await expect(details).toContainText('The image processor could not start. Reload the page or try a current browser.');
  await expect(details).toContainText('WidthOrHeightExceedsLimit');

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

test('psd-to-tiff test fixture runs through the real controls: TIFF header/tags, composite pixels, width fit', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/psd-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(fixturePsd);

  // Defaults (both size fields blank): dimensions unchanged, one ZIP-compressed RGBA page,
  // composite pixels exact — red on the left (the composite), transparent on the right.
  // Layer L1 alone would put red on the right, so this also proves the composite was read.
  const full = await convert(page, 'layers.tiff');
  expect(['II', 'MM']).toContain(full.subarray(0, 2).toString('ascii'));
  expect(full.readUInt16LE(2) === 42 || full.readUInt16BE(2) === 42).toBe(true);
  if (isChromium) expect(full.length).toBe(346);
  const fullSurvey = tiffTags(full);
  expect(fullSurvey.pages).toBe(1);
  expect(fullSurvey.tags.get(256)).toEqual([48]); // ImageWidth
  expect(fullSurvey.tags.get(257)).toEqual([24]); // ImageLength
  expect(fullSurvey.tags.get(258)).toEqual([8, 8, 8, 8]); // BitsPerSample
  expect(fullSurvey.tags.get(259)).toEqual([8]); // Compression: ZIP/Deflate
  expect(fullSurvey.tags.get(262)).toEqual([2]); // Photometric: RGB
  expect(fullSurvey.tags.get(277)).toEqual([4]); // SamplesPerPixel
  expect(fullSurvey.tags.get(279)).toEqual([56]); // StripByteCounts
  expect(fullSurvey.tags.get(317)).toEqual([2]); // Predictor
  expect(fullSurvey.tags.get(338)).toEqual([2]); // ExtraSamples: unassociated alpha
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'tiff', width: 48, height: 24, pages: 1, hasAlpha: true });
  expect(await pixel(full, 8, 12)).toEqual([220, 35, 35, 255]);
  expect(await pixel(full, 23, 12)).toEqual([220, 35, 35, 255]);
  expect(await pixel(full, 24, 12)).toEqual([0, 0, 0, 0]);
  expect(await pixel(full, 40, 12)).toEqual([0, 0, 0, 0]);
  expect(await pixel(full, 0, 0)).toEqual([220, 35, 35, 255]);
  expect(await pixel(full, 47, 23)).toEqual([0, 0, 0, 0]);

  // Width only: fits proportionally to 24 x 12 px; interior pixels unchanged, the hard
  // alpha edge blends under Lanczos (probed alpha 241 / 14), compression/tag shape unchanged.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('24');
  const fitted = await convert(page, 'layers.tiff');
  if (isChromium) expect(fitted.length).toBe(334);
  const fittedSurvey = tiffTags(fitted);
  expect(fittedSurvey.pages).toBe(1);
  expect(fittedSurvey.tags.get(256)).toEqual([24]);
  expect(fittedSurvey.tags.get(257)).toEqual([12]);
  expect(fittedSurvey.tags.get(259)).toEqual([8]); // Compression stays ZIP after resize
  expect(fittedSurvey.tags.get(277)).toEqual([4]);
  expect(fittedSurvey.tags.get(279)).toEqual([43]);
  expect(fittedSurvey.tags.get(338)).toEqual([2]);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'tiff', width: 24, height: 12, pages: 1, hasAlpha: true });
  expect(await pixel(fitted, 4, 6)).toEqual([220, 35, 35, 255]);
  expect(await pixel(fitted, 23, 6)).toEqual([0, 0, 0, 0]);
  expect(await pixel(fitted, 11, 6)).toEqual([220, 35, 35, 241]);
  expect(await pixel(fitted, 12, 6)).toEqual([220, 35, 35, 14]);

  // The "settings" refusal (Width/Height not a whole number in 1-4,096), the encode, timeout
  // and worker-start refusals are quoted in the landing details but not replayed live: the
  // sibling specs reach no verified control path for them, so they are dropped here rather
  // than guessed at. Running with no file selected is likewise UI-unreachable: the run
  // button sits in the generic workspace, hidden until a file is chosen (asserted below).
  await page.goto('/app/psd-to-tiff/');
  await expect(runButton(page)).toBeHidden();
});

test('psd-to-tiff refusals: non-PSD bytes, a 16-bit header, truncated pixels and an over-cap width are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);
  const fixture = await readFile(fixturePsd);
  const patched = (mutate: (view: DataView) => void) => {
    const copy = Buffer.from(fixture);
    mutate(new DataView(copy.buffer, copy.byteOffset, copy.byteLength));
    return copy;
  };
  const psdVariant = 'This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.';

  // Non-PSD bytes named .psd: identify() fails, variantError maps expected==='psd' to the
  // re-save message (not the generic invalid text), and nothing is converted.
  await page.goto('/image-tools/psd-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.psd', mimeType: 'image/vnd.adobe.photoshop', buffer: Buffer.from('not a psd at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(psdVariant, { timeout: 120_000 });
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // 16-bit header (depth 16): identify() rejects it before decode, same re-save message.
  await page.locator('input[type=file]').setInputFiles({
    name: 'layers.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: patched((view) => view.setUint16(22, 16)),
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(psdVariant, { timeout: 120_000 });
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // Truncated inside the composite pixel data (first 200 bytes): the header gate passes,
  // the decoder fails its decompression read, and the worker reports the generic
  // could-not-be-read message (browser-verified) — not a partial conversion.
  await page.goto('/image-tools/psd-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'truncated.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: Buffer.from(fixture.subarray(0, 200)),
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
    { timeout: 120_000 },
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // Header width 4097 (over the 4,096 px cap): refused at ping under the worker limits
  // (WidthOrHeightExceedsLimit in the probe), reported as the dimensions message.
  await page.goto('/image-tools/psd-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'layers.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: patched((view) => view.setUint32(18, 4097)),
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
    { timeout: 120_000 },
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);
});

test('psd-to-tiff landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/psd-to-tiff/');
    await expectPublicGuide(page);
    await expect(page.locator('.ptt-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for psd-to-tiff stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/psd-to-tiff/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ptt-steps')).toHaveCount(0);
});
