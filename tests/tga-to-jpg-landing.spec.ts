import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-built by .scratch/tga-to-jpg-probe/probe.mjs): three 64 × 32 px pictures.
// bands.tga (32-bit, 8,210 bytes, descriptor 0x28 top-origin): four 16 px vertical bands —
// opaque red (220, 36, 34, 255), opaque blue (34, 84, 220, 255), half-transparent green
// (36, 180, 90, 128) and fully transparent (0, 0, 0, 0). bands24.tga is the same picture at
// 24-bit (6,162 bytes, descriptor 0x20, no alpha byte, so green decodes opaque and the last
// band opaque black). halves-bottom.tga / halves-top.tga (both 24-bit, 6,162 bytes) store the
// same displayed image two ways — amber top half (238, 190, 36) over purple bottom half
// (110, 48, 170): descriptor 0x00 bottom-origin (first stored row is the purple bottom) and
// 0x20 top-origin (first stored row is the amber top). Sharp cannot decode TGA, so the spec
// below checks the fixture headers directly; the decoded RGBA values were verified in the
// probe through a Magick PNG intermediate (exact at the sampled centres for all four files).
// Test assets only, never served from the landing page.
//
// The probe mirrors src/tools/image/image-codecs.ts with the repo Magick WASM x86 build —
// the same build the worker loads (the package "magick.wasm" export points at dist/x86):
// identifyTga gate (footer TRUEVISION-XFILE. first; otherwise uncompressed true-colour type 2,
// no colour map, depth 24/32, sides 1–4,096, exact length 18 + ID + pixels, +26 allowed), then
// readImages (format Tga, frameCount 1, ping + read, autoOrient, ICC profile converted to the
// bundled sRGB profile or sRGB assumed, resetPage, strip, depth 8) and the JPG branch of
// prepareOutput (backgroundColor white, alpha removed, quality 92 when blank). Probe results:
// bands.tga blank → 64 × 32 px JPG, 372 bytes; Width 32 → 32 × 16 px, 385 bytes; JPG quality
// 75 → 64 × 32 px, 321 bytes; bands24.tga → 372 bytes; both halves files → 319 bytes each.
// JPEG markers in the probe output: SOF0 (baseline) with sampling byte 0x11 on all three
// components — the code sets no subsampling or progressive option; the encoder default did this.
// Probe-only variants (not fixtures): a footer-carrying 32-bit file decoded identically, an
// ID-field file passed the gate, a top-right-origin (0x30) file decoded left/right correctly,
// and an RLE type-10 file decoded only when it carried the footer (the unfooted RLE header
// fails identifyTga while isTgaLike still routes it to the tgaVariant message).
//
// Pixel tolerances are probe-proven per channel: full-size centres deviate at most 1 from the
// flattened source (blue +1/+1/0, semi-transparent green 145, 216, 172 vs the 145, 217, 172
// alpha-128-over-white blend), fitted-width centres at most 4 (red 216, 39, 33), quality-75
// centres at most 2, origin-half centres at most 1. Assertions below allow 2 / 6 / 3 / 2
// respectively. The fully transparent centre (56, 16) is asserted exactly white
// (255, 255, 255): it sits in the middle of a large flat block, where the probe showed no JPEG
// ringing deviation. Byte lengths are asserted against the probe because the browser worker
// runs the same x86 WASM encoder.
const fixture32 = fileURLToPath(new URL('./fixtures/examples/tga-to-jpg/bands.tga', import.meta.url));
const fixture24 = fileURLToPath(new URL('./fixtures/examples/tga-to-jpg/bands24.tga', import.meta.url));
const fixtureHalvesBottom = fileURLToPath(new URL('./fixtures/examples/tga-to-jpg/halves-bottom.tga', import.meta.url));
const fixtureHalvesTop = fileURLToPath(new URL('./fixtures/examples/tga-to-jpg/halves-top.tga', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

async function expectNear(buffer: Buffer, x: number, y: number, expected: readonly number[], tol: number) {
  const actual = await pixel(buffer, x, y);
  for (let channel = 0; channel < 3; channel += 1) {
    expect(Math.abs(actual[channel] - expected[channel]), `pixel (${x}, ${y}) channel ${channel}`).toBeLessThanOrEqual(tol);
  }
}

// BrowserWorkflow conversion tools carry [data-run], not [data-wb-run] (see bmp-to-jpg spec).
async function convert(page: Page, filename: string) {
  await page.locator('[data-wb-run], [data-run]').click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('tga-to-jpg landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/tga-to-jpg/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/tga-to-jpg\/$/);
  await expect(page.getByRole('heading', { name: 'Convert TGA to JPG', level: 1 })).toBeVisible();

  // No downloadable examples in the guide, and none of the banned trust phrases in the visible copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|stays intact|no uploads? required|zero uploads/i,
  );

  // Section shell: section headings focusable, back-to-tool link.
  for (const id of ['convert-steps', 'worked-example', 'origin-bit', 'flatten-quality', 'tga-inputs', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Test fixtures: headers carry the claimed types, depths, descriptors and dimensions
  // (decoded pixels were probe-verified through Magick, see header comment; sharp has no TGA decoder).
  const tga32 = await readFile(fixture32);
  expect(tga32.length).toBe(8210);
  expect(tga32[1]).toBe(0);
  expect(tga32[2]).toBe(2);
  expect(tga32.readUInt16LE(12)).toBe(64);
  expect(tga32.readUInt16LE(14)).toBe(32);
  expect(tga32[16]).toBe(32);
  expect(tga32[17]).toBe(0x28);
  const tga24 = await readFile(fixture24);
  expect(tga24.length).toBe(6162);
  expect(tga24[2]).toBe(2);
  expect(tga24.readUInt16LE(12)).toBe(64);
  expect(tga24.readUInt16LE(14)).toBe(32);
  expect(tga24[16]).toBe(24);
  expect(tga24[17]).toBe(0x20);
  const halvesBottom = await readFile(fixtureHalvesBottom);
  expect(halvesBottom.length).toBe(6162);
  expect(halvesBottom[16]).toBe(24);
  expect(halvesBottom[17]).toBe(0x00);
  const halvesTop = await readFile(fixtureHalvesTop);
  expect(halvesTop.length).toBe(6162);
  expect(halvesTop[16]).toBe(24);
  expect(halvesTop[17]).toBe(0x20);

  // Steps quote the real controls; the worked example and origin check carry probe-verified numbers.
  const steps = page.locator('.tj-steps');
  await expect(steps).toContainText('Choose TGA');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('JPG quality');
  await expect(steps).toContainText('Convert TGA to JPG');
  await expect(steps).toContainText('texture.jpg');
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('64 × 32');
  await expect(example).toContainText('8,210 B');
  await expect(example).toContainText('372 B');
  await expect(example).toContainText('220, 36, 34');
  await expect(example).toContainText('145, 216, 172');
  await expect(example).toContainText('255, 255, 255');
  await expect(example).toContainText('Width to 32');
  await expect(example).toContainText('385 B');
  await expect(example).toContainText('321 B');

  const origin = page.locator('section[aria-labelledby="origin-bit"]');
  await expect(origin).toContainText('0x20');
  await expect(origin).toContainText('0x00');
  await expect(origin).toContainText('239, 190, 36');
  await expect(origin).toContainText('109, 47, 170');
  await expect(origin).toContainText('319 B');

  // Flatten/quality truths: white background with alpha removed, blank quality = 92,
  // lossy honesty, and no sampling/progressive option set in code.
  const flatten = page.locator('section[aria-labelledby="flatten-quality"]');
  await expect(flatten).toContainText('255, 255, 255');
  await expect(flatten).toContainText('Blank quality means 92');
  await expect(flatten).toContainText('no chroma-subsampling');
  await expect(flatten.locator('a[href="/image-tools/tga-to-png/"]')).toBeVisible();

  // TGA-input truths: no leading signature, footer-first identification, strict unfooted
  // header shape, 24-bit stays opaque, 32-bit alpha decoded then flattened, 8-bit sRGB.
  const inputs = page.locator('section[aria-labelledby="tga-inputs"]');
  await expect(inputs).toContainText('TRUEVISION-XFILE.');
  await expect(inputs).toContainText('24-bit');
  await expect(inputs).toContainText('0, 0, 0');
  await expect(inputs).toContainText('8-bit sRGB');
  await expect(inputs.locator('a[href="/image-tools/resize-image/"]')).toBeVisible();

  // Limits and failure wording live in closed detail until opened.
  const details = page.locator('.tj-technical');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('texture.jpg');
  await expect(details).toContainText(
    'This TGA file uses compression or a pixel depth this tool cannot read. Re-save it as an uncompressed 24-bit or 32-bit TGA and try again.',
  );
  await expect(details).toContainText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(details).toContainText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  );
  await expect(details).toContainText('Check the image settings and try again.');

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

test('tga-to-jpg test fixtures run through the real controls: white flattening at full size, fitted width and typed quality, 24-bit stays opaque, origin rows not flipped, footered RLE decoded, published refusals', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/tga-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(fixture32);

  // Blank size and quality (92): JPEG SOI and dimensions, centres within 2 per channel,
  // transparent centre exactly white.
  const full = await convert(page, 'bands.jpg');
  expect([full[0], full[1]]).toEqual([0xff, 0xd8]);
  expect(full.length).toBe(372);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false, channels: 3 });
  await expectNear(full, 8, 16, [220, 36, 34], 2);
  await expectNear(full, 24, 16, [34, 84, 220], 2);
  await expectNear(full, 40, 16, [145, 217, 172], 2); // alpha-128 green flattened over white
  expect(await pixel(full, 56, 16)).toEqual([255, 255, 255, 255]);

  // Width only: fits proportionally to 32 × 16 px; centres within 6 (probe max deviation 4).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands.jpg');
  expect(fitted.length).toBe(385);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 32, height: 16, hasAlpha: false });
  await expectNear(fitted, 4, 8, [220, 36, 34], 6);
  await expectNear(fitted, 12, 8, [34, 84, 220], 6);
  await expectNear(fitted, 20, 8, [145, 217, 172], 6);
  expect(await pixel(fitted, 28, 8)).toEqual([255, 255, 255, 255]);

  // Typed quality 75 at full size: still lossy JPEG, smaller probe file, centres within 3.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('');
  await page.getByRole('spinbutton', { name: 'JPG quality', exact: true }).fill('75');
  const q75 = await convert(page, 'bands.jpg');
  expect(q75.length).toBe(321);
  await expect(sharp(q75).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false });
  await expectNear(q75, 8, 16, [220, 36, 34], 3);
  await expectNear(q75, 24, 16, [34, 84, 220], 3);
  await expectNear(q75, 40, 16, [145, 217, 172], 3);
  expect(await pixel(q75, 56, 16)).toEqual([255, 255, 255, 255]);

  // The "settings" refusal (Width/Height not a whole number in 1–4,096, quality not in 1–100)
  // is documented in the landing but not replayed live: the sibling conversion specs reach no
  // verified control path for it, so it is dropped here rather than guessed at.

  // The 24-bit fixture has no alpha: green stays opaque and the darkest band stays black,
  // not flattened white.
  await page.goto('/image-tools/tga-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(fixture24);
  const opaque = await convert(page, 'bands24.jpg');
  expect(opaque.length).toBe(372);
  await expect(sharp(opaque).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false });
  await expectNear(opaque, 8, 16, [220, 36, 34], 2);
  await expectNear(opaque, 40, 16, [36, 180, 90], 2);
  expect(await pixel(opaque, 56, 16)).toEqual([0, 0, 0, 255]);

  // Origin fixtures: the same displayed halves stored bottom-first (0x00) and top-first
  // (0x20) both come out amber on top and purple below, centres within 2 (probe max 1).
  for (const [fixture, filename] of [
    [fixtureHalvesBottom, 'halves-bottom.jpg'],
    [fixtureHalvesTop, 'halves-top.jpg'],
  ] as const) {
    await page.goto('/image-tools/tga-to-jpg/');
    await page.locator('input[type=file]').setInputFiles(fixture);
    const halves = await convert(page, filename);
    expect([halves[0], halves[1]]).toEqual([0xff, 0xd8]);
    expect(halves.length).toBe(319);
    await expect(sharp(halves).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false });
    await expectNear(halves, 32, 8, [238, 190, 36], 2);
    await expectNear(halves, 32, 24, [110, 48, 170], 2);
  }

  // A footered RLE (type 10) TGA is identified by its footer and decoded, even though the
  // same RLE picture without the footer is refused below. Built here as one raw packet per
  // row over the opaque bands picture; probe file was 6,220 bytes → 372-byte JPG.
  const bandsRgb = [[220, 36, 34], [34, 84, 220], [36, 180, 90], [0, 0, 0]];
  const rleParts: Buffer[] = [Buffer.alloc(18)];
  rleParts[0][2] = 10;
  rleParts[0].writeUInt16LE(64, 12);
  rleParts[0].writeUInt16LE(32, 14);
  rleParts[0][16] = 24;
  rleParts[0][17] = 0x20;
  for (let y = 0; y < 32; y += 1) {
    const row = Buffer.alloc(1 + 64 * 3);
    row[0] = 63;
    let offset = 1;
    for (let x = 0; x < 64; x += 1) {
      const [r, g, b] = bandsRgb[Math.floor(x / 16)];
      row[offset++] = b;
      row[offset++] = g;
      row[offset++] = r;
    }
    rleParts.push(row);
  }
  const rleFooter = Buffer.alloc(26);
  rleFooter.write('TRUEVISION-XFILE.', 8, 'ascii');
  rleParts.push(rleFooter);
  const rle = Buffer.concat(rleParts);
  expect(rle.length).toBe(6220);
  await page.goto('/image-tools/tga-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'rle.tga', mimeType: 'image/x-tga', buffer: rle });
  const rleJpg = await convert(page, 'rle.jpg');
  expect(rleJpg.length).toBe(372);
  await expect(sharp(rleJpg).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false });
  await expectNear(rleJpg, 8, 16, [220, 36, 34], 2);
  await expectNear(rleJpg, 40, 16, [36, 180, 90], 2);
  expect(await pixel(rleJpg, 56, 16)).toEqual([0, 0, 0, 255]);

  // A footered TGA over the 4,096 px side cap is identified, then refused on dimensions.
  const wideWidth = 4097;
  const wideHeight = 4;
  const wide = Buffer.alloc(18 + wideWidth * wideHeight * 3 + 26);
  wide[2] = 2;
  wide.writeUInt16LE(wideWidth, 12);
  wide.writeUInt16LE(wideHeight, 14);
  wide[16] = 24;
  wide[17] = 0x20;
  wide.write('TRUEVISION-XFILE.', wide.length - 18, 'ascii');
  await page.goto('/image-tools/tga-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.tga', mimeType: 'image/x-tga', buffer: wide });
  await page.locator('[data-wb-run], [data-run]').click();
  const wideError = page.getByRole('alert');
  await expect(wideError).toBeVisible({ timeout: 60000 });
  await expect(wideError).toHaveText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // An unfooted RLE header is TGA-like but fails the strict identification shape, so it is
  // refused with the TGA-variant wording and produces no download.
  const rlePlainHeader = Buffer.alloc(100);
  rlePlainHeader[2] = 10;
  rlePlainHeader.writeUInt16LE(64, 12);
  rlePlainHeader.writeUInt16LE(32, 14);
  rlePlainHeader[16] = 32;
  rlePlainHeader[17] = 0x28;
  await page.goto('/image-tools/tga-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'rle-plain.tga', mimeType: 'image/x-tga', buffer: rlePlainHeader });
  await page.locator('[data-wb-run], [data-run]').click();
  const variantError = page.getByRole('alert');
  await expect(variantError).toBeVisible({ timeout: 60000 });
  await expect(variantError).toHaveText(
    'This TGA file uses compression or a pixel depth this tool cannot read. Re-save it as an uncompressed 24-bit or 32-bit TGA and try again.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // Non-TGA bytes named .tga are refused as unreadable, not converted.
  await page.goto('/image-tools/tga-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.tga', mimeType: 'image/x-tga', buffer: Buffer.from('not a tga') });
  await page.locator('[data-wb-run], [data-run]').click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 60000 });
  await expect(invalidError).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);
});

test('tga-to-jpg landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/tga-to-jpg/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for tga-to-jpg stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/tga-to-jpg/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.tj-section')).toHaveCount(0);
});
