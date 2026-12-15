import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-built by .scratch/tga-to-avif-probe/probe.mjs, Node Buffer 18-byte TGA header,
// BGR(A) pixel order, x/y origins zero; never served by the landing):
// bands.tga — type 2, 24-bit, descriptor 0x20 (top-left), 64 × 32 px, 6,162 B. Bands:
//   (215,45,40), (30,90,215), (40,175,85); right band top (245,195,35) / bottom (25,35,40).
// origin-bottom.tga — same logical picture, type 2, descriptor 0x00 (bottom-left), stored
//   bottom-up; 6,162 B. Proves the decoder, not the identifier, interprets the descriptor.
// alpha32.tga — type 2, 32-bit, descriptor 0x28 (top-left + 8 alpha bits), 64 × 32 px, 8,210 B.
//   Fourth byte as alpha: 255 / 0 / 128 / 255 across four bands.
// rle10.tga — type 10 run-length, 24-bit, descriptor 0x20, no footer, 530 B (one 16 px run
//   packet per band per row). rle10-footer.tga — same packets plus the 26-byte footer, 556 B.
// colormap1-footer.tga — type 1, colour-map type 1, 8-bit indexes into five 24-bit entries,
//   descriptor 0x20, plus footer, 2,107 B.
// Probe (repo @imagemagick/magick-wasm x86 build, mirroring image-codecs.ts: identifyTga strict
// exact-size path and footer-signature path, isTgaLike -> tgaVariant, TGA-pinned ping/read with
// frameCount 1, validateFrames caps, autoOrient, ICC->sRGB branch, strip, depth 8,
// resizeConversion fit-inside, prepareOutput AVIF quality = quality ?? 85 with no speed or lossless
// define, AVIF write + brand verify): default AVIF 367 B, brand 'avif', 64 × 32 px, no alpha;
// full-image deviation vs the TGA max 4 per RGB channel (mean 0.736). Width 32 -> 32 × 16 px, 348 B.
// Quality 100 -> max deviation 1 (mean 0.250); quality 50 -> max 5 (mean 0.813): quality 100 is not
// exact on this picture, matching the code (no lossless branch for AVIF). Alpha fixture -> 529 B AVIF
// with alpha (hasAlpha true), max RGB deviation 2, alpha exact at band centres (0 and 128).
// Both origin descriptors (0x20 and 0x00) and a 0x30 probe variant decoded the same logical
// picture exactly (via PNG transport) and encoded to the same 367 B AVIF samples. The footered
// type 10 and type 1 fixtures likewise decoded exactly and encoded to 367 B; the same files
// without the footer pass isTgaLike but fail identifyTga, so the pipeline refuses them with
// tgaVariant before decoding (the probe's decoder-only call read them fine — no pipeline claim).
// A footered file truncated mid-pixels threw UnableToReadImageData in the probe read step.
// Browser assertions below use a per-channel tolerance of 4, the probe-proven maximum at the
// default quality; exact encoded byte counts are not asserted (recorded in the probe log as a
// quantity not proven identical across runtimes), so Chromium assertions are never weakened.
//
// Engine note: decoding/encoding is the MagickWASM worker in image-codecs.ts, not native browser
// image decode, so native AVIF/TGA support does not gate the conversion result. The probe ran
// without the browser worker's ResourceLimits, so oversize-ping timing may differ in Chromium;
// no browser assertion here depends on that path (oversize files are covered by code-quoted copy).
const bandsTga = fileURLToPath(new URL('./fixtures/examples/tga-to-avif/bands.tga', import.meta.url));
const bottomTga = fileURLToPath(new URL('./fixtures/examples/tga-to-avif/origin-bottom.tga', import.meta.url));
const alphaTga = fileURLToPath(new URL('./fixtures/examples/tga-to-avif/alpha32.tga', import.meta.url));
const rleTga = fileURLToPath(new URL('./fixtures/examples/tga-to-avif/rle10.tga', import.meta.url));
const rleFooterTga = fileURLToPath(new URL('./fixtures/examples/tga-to-avif/rle10-footer.tga', import.meta.url));
const cmapFooterTga = fileURLToPath(new URL('./fixtures/examples/tga-to-avif/colormap1-footer.tga', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

// Fixtures are left-to-right (descriptor bit 4 clear); bit 5 (0x20) selects top-down storage,
// its absence means the first stored row is the bottom display row. Pixel bytes are BGR(A).
function tgaPixel(bytes: Buffer, x: number, y: number): number[] {
  const idLength = bytes[0];
  const width = bytes.readUInt16LE(12);
  const height = bytes.readUInt16LE(14);
  const depth = bytes[16];
  const topDown = (bytes[17] & 0x20) !== 0;
  const storedRow = topDown ? y : height - 1 - y;
  const offset = 18 + idLength + (storedRow * width + x) * (depth / 8);
  const rgb = [bytes[offset + 2], bytes[offset + 1], bytes[offset]];
  return depth === 32 ? [...rgb, bytes[offset + 3]] : [...rgb, 255];
}

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Probe-proven tolerance: at the coded default quality the largest per-channel deviation over the
// whole 64 × 32 picture was 4 (24-bit) and 2 RGB / 0 alpha (32-bit alpha fixture); quality 100
// reached 1. Sampled browser pixels are therefore asserted within 4 per channel, never exactly.
const TOL = 4;
async function expectPixelWithin(buffer: Buffer, x: number, y: number, expected: number[]) {
  const got = await pixel(buffer, x, y);
  for (let channel = 0; channel < 4; channel += 1) {
    expect(Math.abs(got[channel] - expected[channel]), `pixel ${x},${y} channel ${channel}: got ${got}, expected ~${expected}`).toBeLessThanOrEqual(TOL);
  }
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert TGA to AVIF"; [data-wb-run] is the WorkbenchWorkflow
// selector and does not exist on this page. The locator therefore accepts either attribute,
// leading with [data-wb-run] as requested.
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

test('tga-to-avif landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/tga-to-avif/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/tga-to-avif\/$/);
  await expect(page.getByRole('heading', { name: 'Convert TGA to AVIF', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'tga-input-alpha', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.ba-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // The private 24-bit fixture really is the hand-built 6,162-byte type 2 TGA, header and pixels.
  const bands = await readFile(bandsTga);
  expect(bands.length).toBe(6_162);
  expect(bands[0]).toBe(0); // idLength
  expect(bands[1]).toBe(0); // colour-map type: none
  expect(bands[2]).toBe(2); // image type: uncompressed true-colour
  expect(bands.readUInt16LE(12)).toBe(64);
  expect(bands.readUInt16LE(14)).toBe(32);
  expect(bands[16]).toBe(24);
  expect(bands[17]).toBe(0x20); // descriptor: top-left origin
  expect(bands[17] & 0x0f).toBe(0); // no alpha bits declared at 24-bit
  expect(tgaPixel(bands, 8, 16)).toEqual([215, 45, 40, 255]);
  expect(tgaPixel(bands, 24, 16)).toEqual([30, 90, 215, 255]);
  expect(tgaPixel(bands, 40, 16)).toEqual([40, 175, 85, 255]);
  expect(tgaPixel(bands, 56, 8)).toEqual([245, 195, 35, 255]); // top of right band
  expect(tgaPixel(bands, 56, 24)).toEqual([25, 35, 40, 255]); // bottom of right band
  // Exact-size identifier arithmetic: 18 + idLength + 64*32*3.
  expect(bands.length).toBe(18 + bands[0] + 64 * 32 * 3);

  // The bottom-origin fixture holds the same logical picture stored in the opposite row order.
  const bottom = await readFile(bottomTga);
  expect(bottom.length).toBe(6_162);
  expect(bottom[2]).toBe(2);
  expect(bottom[16]).toBe(24);
  expect(bottom[17]).toBe(0x00); // descriptor: bottom-left origin
  expect(tgaPixel(bottom, 56, 8)).toEqual([245, 195, 35, 255]);
  expect(tgaPixel(bottom, 56, 24)).toEqual([25, 35, 40, 255]);
  expect(bottom.subarray(18, 21).toString('hex')).toBe(Buffer.from([40, 45, 215]).toString('hex')); // first stored pixel = display bottom-left band colour (BGR)

  // The private 32-bit fixture carries alpha in its fourth byte, descriptor 0x28.
  const alpha = await readFile(alphaTga);
  expect(alpha.length).toBe(8_210);
  expect(alpha[2]).toBe(2);
  expect(alpha[16]).toBe(32);
  expect(alpha[17]).toBe(0x28); // top-left origin + 8 alpha bits
  expect(tgaPixel(alpha, 8, 16)).toEqual([215, 45, 40, 255]);
  expect(tgaPixel(alpha, 24, 16)).toEqual([12, 24, 36, 0]);
  expect(tgaPixel(alpha, 40, 16)).toEqual([40, 175, 85, 128]);
  expect(tgaPixel(alpha, 56, 16)).toEqual([245, 195, 35, 255]);

  // RLE pair: identical packets, footer is the only difference the identifier cares about.
  const rle = await readFile(rleTga);
  expect(rle.length).toBe(530);
  expect(rle[1]).toBe(0);
  expect(rle[2]).toBe(10); // run-length true-colour
  expect(rle[16]).toBe(24);
  expect(rle[17]).toBe(0x20);
  const rleFooter = await readFile(rleFooterTga);
  expect(rleFooter.length).toBe(556);
  expect(rleFooter.subarray(0, 530).equals(rle)).toBe(true);
  expect(rleFooter.subarray(rleFooter.length - 18, rleFooter.length - 1).toString('ascii')).toBe('TRUEVISION-XFILE.');

  // Colour-mapped footer fixture: type 1, five 24-bit entries, 8-bit indexes, footer signature.
  const cmap = await readFile(cmapFooterTga);
  expect(cmap.length).toBe(2_107);
  expect(cmap[1]).toBe(1); // colour map present
  expect(cmap[2]).toBe(1); // uncompressed colour-mapped
  expect(cmap.readUInt16LE(5)).toBe(5); // colour-map length
  expect(cmap[7]).toBe(24); // colour-map entry size
  expect(cmap[16]).toBe(8); // pixel depth = index size
  expect(cmap.subarray(cmap.length - 18, cmap.length - 1).toString('ascii')).toBe('TRUEVISION-XFILE.');

  // Steps quote the real controls, including the AVIF quality default and the missing toggles.
  const steps = page.locator('.ba-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose TGA');
  await expect(steps).toContainText('.tpic');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('AVIF quality');
  await expect(steps).toContainText('default of 85');
  await expect(steps).toContainText('no speed field');
  await expect(steps).toContainText('no lossless toggle');
  await expect(steps).toContainText('Convert TGA to AVIF');
  await expect(steps).toContainText('photo.avif');

  // Worked example carries the probe-verified dimensions, bytes, deviation and quality truth.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('64 × 32');
  await expect(worked).toContainText('6,162 B');
  await expect(worked).toContainText('367 B AVIF');
  await expect(worked).toContainText('215, 45, 40');
  await expect(worked).toContainText('214, 45, 40');
  await expect(worked).toContainText('245, 195, 36');
  await expect(worked).toContainText('26, 36, 38');
  await expect(worked).toContainText('largest channel change was 4');
  await expect(worked).toContainText('32 × 16');
  await expect(worked).toContainText('348 B');
  await expect(worked).toContainText('not a lossless switch');
  await expect(worked).toContainText('328 B at 50');
  await expect(page.locator('a[href="/image-tools/tga-to-png/"]').first()).toBeVisible();

  // TGA input section: identifier paths, descriptor origin, footer reach, sRGB/strip, 32-bit alpha.
  const input = page.locator('section[aria-labelledby="tga-input-alpha"]');
  await expect(input).toContainText('TRUEVISION-XFILE.');
  await expect(input).toContainText('at least 30 bytes');
  await expect(input).toContainText('0x20');
  await expect(input).toContainText('0x00');
  await expect(input).toContainText('autoOrient()');
  await expect(input).toContainText('556 B');
  await expect(input).toContainText('2,107 B');
  await expect(input).toContainText('8-bit sRGB');
  await expect(input).toContainText('alpha 128');
  await expect(input).toContainText('529 B AVIF');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.ba-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('default of 85');
  await expect(details).toContainText('This file could not be read as a supported image. Choose a valid file in one of the listed formats.');
  await expect(details).toContainText('This TGA file uses compression or a pixel depth this tool cannot read. Re-save it as an uncompressed 24-bit or 32-bit TGA and try again.');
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

test('tga-to-avif test fixture runs through the real controls: AVIF brand, dimensions, pixels within probe tolerance, width fit, quality 100', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/tga-to-avif/');
  await page.locator('input[type=file]').setInputFiles(bandsTga);

  // Defaults (size and quality blank = coded quality 85): lossy pixels within the probe maximum.
  const full = await convert(page, 'bands.avif');
  expect(full.subarray(8, 12).toString('ascii')).toBe('avif'); // ftyp major brand, as verifyOutput checks
  await expect(sharp(full).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, hasAlpha: false });
  await expectPixelWithin(full, 8, 16, [215, 45, 40, 255]);
  await expectPixelWithin(full, 24, 16, [30, 90, 215, 255]);
  await expectPixelWithin(full, 40, 16, [40, 175, 85, 255]);
  await expectPixelWithin(full, 56, 8, [245, 195, 35, 255]);
  await expectPixelWithin(full, 56, 24, [25, 35, 40, 255]);

  // Quality 100 is wired through the same branch (no lossless switch in code); probe maximum was 1,
  // asserted here within the same tolerance of 4. Clear it afterwards.
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('100');
  const q100 = await convert(page, 'bands.avif');
  expect(q100.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(q100).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32 });
  await expectPixelWithin(q100, 24, 16, [30, 90, 215, 255]);
  await expectPixelWithin(q100, 56, 24, [25, 35, 40, 255]);
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('');

  // Width only: fits proportionally to 32 × 16 px, zones intact within tolerance.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands.avif');
  expect(fitted.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 32, height: 16 });
  await expectPixelWithin(fitted, 4, 8, [215, 45, 40, 255]);
  await expectPixelWithin(fitted, 12, 8, [30, 90, 215, 255]);
  await expectPixelWithin(fitted, 20, 8, [40, 175, 85, 255]);
  await expectPixelWithin(fitted, 28, 4, [245, 195, 35, 255]);
  await expectPixelWithin(fitted, 28, 12, [25, 35, 40, 255]);
});

test('tga-to-avif bottom-left descriptor fixture presents the same display picture through the real controls', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/tga-to-avif/');
  await page.locator('input[type=file]').setInputFiles(bottomTga);

  // Descriptor 0x00 stores the first row at the bottom; the AVIF must still show yellow on top.
  const out = await convert(page, 'origin-bottom.avif');
  expect(out.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(out).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, hasAlpha: false });
  await expectPixelWithin(out, 8, 16, [215, 45, 40, 255]);
  await expectPixelWithin(out, 24, 16, [30, 90, 215, 255]);
  await expectPixelWithin(out, 40, 16, [40, 175, 85, 255]);
  await expectPixelWithin(out, 56, 8, [245, 195, 35, 255]);
  await expectPixelWithin(out, 56, 24, [25, 35, 40, 255]);
});

test('tga-to-avif 32-bit fixture keeps alpha through the real controls', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/tga-to-avif/');
  await page.locator('input[type=file]').setInputFiles(alphaTga);

  const out = await convert(page, 'alpha32.avif');
  expect(out.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(out).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, hasAlpha: true });
  await expectPixelWithin(out, 8, 16, [215, 45, 40, 255]);
  // Fully transparent band: alpha is the claim (probe read alpha 0 exactly); RGB under alpha 0 is
  // not asserted, as some encoders may rewrite colour that cannot be seen.
  const transparent = await pixel(out, 24, 16);
  expect(transparent[3]).toBeLessThanOrEqual(TOL);
  await expectPixelWithin(out, 40, 16, [40, 175, 85, 128]);
  await expectPixelWithin(out, 56, 16, [245, 195, 35, 255]);
});

test('tga-to-avif footer signature carries RLE and colour-mapped fixtures through the real controls', async ({ page }) => {
  test.setTimeout(300_000);

  // Type 10 run-length packets plus the 26-byte TRUEVISION footer: identifier accepts by
  // signature, the pinned TGA decoder reads the packets to the same logical picture.
  await page.goto('/image-tools/tga-to-avif/');
  await page.locator('input[type=file]').setInputFiles(rleFooterTga);
  const rleOut = await convert(page, 'rle10-footer.avif');
  expect(rleOut.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(rleOut).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, hasAlpha: false });
  await expectPixelWithin(rleOut, 8, 16, [215, 45, 40, 255]);
  await expectPixelWithin(rleOut, 56, 8, [245, 195, 35, 255]);
  await expectPixelWithin(rleOut, 56, 24, [25, 35, 40, 255]);

  // Type 1 colour-mapped indexes plus footer: same signature path, same logical picture.
  await page.goto('/image-tools/tga-to-avif/');
  await page.locator('input[type=file]').setInputFiles(cmapFooterTga);
  const cmapOut = await convert(page, 'colormap1-footer.avif');
  expect(cmapOut.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(cmapOut).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, hasAlpha: false });
  await expectPixelWithin(cmapOut, 24, 16, [30, 90, 215, 255]);
  await expectPixelWithin(cmapOut, 56, 8, [245, 195, 35, 255]);
  await expectPixelWithin(cmapOut, 56, 24, [25, 35, 40, 255]);
});

test('tga-to-avif refusals: non-TGA bytes named .tga and footless RLE are refused with no download', async ({ page }) => {
  test.setTimeout(180_000);

  // Plain text named .tga fails both identifier paths and the broader TGA-like survey
  // (colour-map byte is 'o'), so the generic unreadable message applies.
  await page.goto('/image-tools/tga-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.tga', mimeType: 'image/x-tga', buffer: Buffer.from('not a tga file at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Genuine PNG bytes named .tga identify as PNG, not the expected TGA, and are not TGA-like
  // either (colour-map byte is 'P', sides at bytes 12/14 exceed the survey range): same refusal.
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
  await page.goto('/image-tools/tga-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.tga', mimeType: 'image/x-tga', buffer: png });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // The footless type 10 RLE fixture is TGA-like (type 10 in the survey set, depth 24, sides
  // within 8,192) but fails the strict identifier (type must be 2, and there is no footer
  // signature), so the worker maps it to the TGA-specific variant message before any decode.
  await page.goto('/image-tools/tga-to-avif/');
  await page.locator('input[type=file]').setInputFiles(rleTga);
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This TGA file uses compression or a pixel depth this tool cannot read. Re-save it as an uncompressed 24-bit or 32-bit TGA and try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Dropped as UI-unreachable (no live assertion):
  // - the shared 'sequence' refusal can only trigger when animated-PNG (acTL) or AVIS-brand
  //   bytes are misnamed .tga; the input stage accepts only .tga/.tpic names and TGA mime
  //   types, and the message text refers to still PNG/AVIF/HEIC images, not to TGA input, so
  //   no TGA path reaches it.
  // - running with no file selected cannot be triggered from the tool stage: the run button sits
  //   inside the workspace, which stays hidden until a file is chosen, so the workflow's
  //   minimum-files guard is UI-unreachable here (the landing quotes only reachable refusals).
  await page.goto('/app/tga-to-avif/');
  await expect(runButton(page)).toBeHidden();
});

test('tga-to-avif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/tga-to-avif/');
    await expectPublicGuide(page);
    await expect(page.locator('.ba-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for tga-to-avif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/tga-to-avif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ba-steps')).toHaveCount(0);
});
