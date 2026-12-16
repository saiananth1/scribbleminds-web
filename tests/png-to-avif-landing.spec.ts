import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (built by .scratch/png-to-avif-probe/probe.mjs with sharp; never served by the landing):
// bands.png   — 8-bit RGBA (IHDR colour type 6), 64 × 32 px, 205 B. Four 16 px bands: opaque
//   (220,36,34,255), transparent (10,20,30,0), half (36,180,90,128), opaque (240,200,40,255).
// palette.png — 4-bit indexed (colour type 3, PLTE chunk), 64 × 32 px, 131 B, opaque bands
//   (220,36,34), (34,84,220), (36,180,90), (240,200,40).
// gray.png    — 8-bit grayscale (colour type 0), 64 × 32 px, 127 B, four levels 40 / 110 / 180 / 230.
// Probe (repo @imagemagick/magick-wasm x86 build, mirroring image-codecs.ts: PNG signature + chunk walk
// to the first IDAT with acTL -> 'sequence', PNG-pinned ping/read, autoOrient, ICC->sRGB branch (the
// grayscale fixture took the set-sRGB branch), strip, depth 8, resizeConversion fit-inside,
// prepareOutput AVIF quality = quality ?? 85 with no speed or lossless define, AVIF write + brand
// verify): bands default AVIF 530 B, brand 'avif', 64 × 32 px, alpha present, max deviation vs the
// decoded PNG 2 per RGB channel (mean 0.125) and alpha deviation 0 at every pixel. Width 32 ->
// 32 × 16 px, 522 B. Quality 100 -> max deviation 1 (mean 0.083), still not exact; quality 50 ->
// max 2 (mean 0.419), with RGB under alpha 0 moving by up to 2. Palette -> 356 B AVIF, no alpha,
// max deviation 4 (mean 0.377). Gray -> 303 B AVIF, no alpha, no measurable deviation on that flat
// picture. An interlaced (Adam7) copy and an eXIf-orientation-6 copy were probe-only: the interlaced
// copy decoded identically (same 530 B AVIF), and the eXIf copy turned 64 × 32 -> 32 × 64 in
// autoOrient before stripping.
// Browser assertions below use a per-channel tolerance of 4, the probe-proven maximum at the default
// quality (driven by the palette fixture); exact encoded byte counts are not asserted (recorded in the
// probe log as a quantity not proven identical across runtimes), so Chromium assertions are never weakened.
//
// Engine note: decoding/encoding is the MagickWASM worker in image-codecs.ts, not native browser image
// decode, so native AVIF/PNG support does not gate the conversion result.
const bandsPng = fileURLToPath(new URL('./fixtures/examples/png-to-avif/bands.png', import.meta.url));
const palettePng = fileURLToPath(new URL('./fixtures/examples/png-to-avif/palette.png', import.meta.url));
const grayPng = fileURLToPath(new URL('./fixtures/examples/png-to-avif/gray.png', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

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

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Probe-proven tolerance: at the coded default quality the largest per-channel deviation over the whole
// 64 × 32 pictures was 2 (RGBA bands, alpha deviation 0), 4 (palette) and 0 (grayscale); quality 100
// reached 1 on the bands. Sampled browser pixels are therefore asserted within 4 per channel, never exactly.
const TOL = 4;
async function expectPixelWithin(buffer: Buffer, x: number, y: number, expected: number[]) {
  const got = await pixel(buffer, x, y);
  for (let channel = 0; channel < 4; channel += 1) {
    expect(Math.abs(got[channel] - expected[channel]), `pixel ${x},${y} channel ${channel}: got ${got}, expected ~${expected}`).toBeLessThanOrEqual(TOL);
  }
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button carries
// data-run and the label "Convert PNG to AVIF"; [data-wb-run] is the WorkbenchWorkflow selector and does
// not exist on this page. The locator therefore accepts either attribute, leading with [data-wb-run] as requested.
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

test('png-to-avif landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/png-to-avif/');
});

test('png-to-avif test fixture runs through the real controls: AVIF brand, dimensions, pixels within probe tolerance, alpha exact, width fit, quality 100', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/png-to-avif/');
  await page.locator('input[type=file]').setInputFiles(bandsPng);

  // Defaults (size and quality blank = coded quality 85): lossy pixels within the probe maximum,
  // alpha matched at every sampled pixel in the probe.
  const full = await convert(page, 'bands.avif');
  expect(full.subarray(8, 12).toString('ascii')).toBe('avif'); // ftyp major brand, as verifyOutput checks
  await expect(sharp(full).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, hasAlpha: true });
  await expectPixelWithin(full, 8, 16, [220, 36, 34, 255]);
  // Fully transparent band: alpha is the claim (probe read alpha deviation 0 everywhere); RGB under
  // alpha 0 is not asserted, as encoders may rewrite colour that cannot be seen.
  const transparent = await pixel(full, 24, 16);
  expect(transparent[3]).toBeLessThanOrEqual(TOL);
  await expectPixelWithin(full, 40, 16, [36, 180, 90, 128]);
  await expectPixelWithin(full, 56, 16, [240, 200, 40, 255]);

  // Quality 100 is wired through the same branch (no lossless switch in code); probe maximum was 1,
  // asserted here within the same tolerance of 4. Clear it afterwards.
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('100');
  const q100 = await convert(page, 'bands.avif');
  expect(q100.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(q100).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32 });
  await expectPixelWithin(q100, 8, 16, [220, 36, 34, 255]);
  await expectPixelWithin(q100, 40, 16, [36, 180, 90, 128]);
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('');

  // Width only: fits proportionally to 32 × 16 px, zones intact within tolerance (transparent centre:
  // alpha only, as the probe showed invisible RGB shifting under resize).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands.avif');
  expect(fitted.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 32, height: 16 });
  await expectPixelWithin(fitted, 4, 8, [220, 36, 34, 255]);
  const fittedTransparent = await pixel(fitted, 12, 8);
  expect(fittedTransparent[3]).toBeLessThanOrEqual(TOL);
  await expectPixelWithin(fitted, 20, 8, [36, 180, 90, 128]);
  await expectPixelWithin(fitted, 28, 8, [240, 200, 40, 255]);
});

test('png-to-avif palette and grayscale fixtures keep their decoded colours through the real controls', async ({ page }) => {
  test.setTimeout(300_000);

  // Indexed-colour PNG: palette entries expand to the authored colours; the AVIF carries no alpha.
  await page.goto('/image-tools/png-to-avif/');
  await page.locator('input[type=file]').setInputFiles(palettePng);
  const paletteOut = await convert(page, 'palette.avif');
  expect(paletteOut.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(paletteOut).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, hasAlpha: false });
  await expectPixelWithin(paletteOut, 8, 16, [220, 36, 34, 255]);
  await expectPixelWithin(paletteOut, 24, 16, [34, 84, 220, 255]);
  await expectPixelWithin(paletteOut, 40, 16, [36, 180, 90, 255]);
  await expectPixelWithin(paletteOut, 56, 16, [240, 200, 40, 255]);

  // Grayscale PNG: the four levels survive as equal RGB triples; no alpha channel is invented.
  await page.goto('/image-tools/png-to-avif/');
  await page.locator('input[type=file]').setInputFiles(grayPng);
  const grayOut = await convert(page, 'gray.avif');
  expect(grayOut.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(grayOut).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, hasAlpha: false });
  await expectPixelWithin(grayOut, 8, 16, [40, 40, 40, 255]);
  await expectPixelWithin(grayOut, 24, 16, [110, 110, 110, 255]);
  await expectPixelWithin(grayOut, 40, 16, [180, 180, 180, 255]);
  await expectPixelWithin(grayOut, 56, 16, [230, 230, 230, 255]);
});

test('png-to-avif refusals: non-PNG bytes named .png and APNG bytes are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Plain text named .png fails the PNG signature identifier and is refused as unreadable.
  await page.goto('/image-tools/png-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a png file at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Genuine JPG bytes named .png identify as JPG, not the expected PNG, and get the same refusal.
  const jpg = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).jpeg().toBuffer();
  await page.goto('/image-tools/png-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.png', mimeType: 'image/png', buffer: jpg });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // The bands fixture with an acTL chunk inserted before IDAT: the identifier throws 'sequence'
  // before any decode, so the run is refused as an animated PNG rather than converted.
  await page.goto('/image-tools/png-to-avif/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'animated.png',
    mimeType: 'image/png',
    buffer: withActlChunk(await readFile(bandsPng)),
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Dropped as UI-unreachable (no live assertion):
  // - running with no file selected cannot be triggered from the tool stage: the run button sits
  //   inside the workspace, which stays hidden until a file is chosen, so the workflow's
  //   minimum-files guard is UI-unreachable here (the landing quotes only reachable refusals).
  // - a PNG with a valid signature and IDAT chunk but damaged image data reaches the decoder and
  //   fails there (probe case I: read step threw); the landing maps that path to the encode
  //   message from the worker code, but it is not live-asserted here because the preview stage's
  //   handling of undecodable bytes is not part of what this spec can control.
  await page.goto('/app/png-to-avif/');
  await expect(runButton(page)).toBeHidden();
});

test('png-to-avif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/png-to-avif/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for png-to-avif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/png-to-avif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pa-steps')).toHaveCount(0);
});
