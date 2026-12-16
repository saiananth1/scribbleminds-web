import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture (copied unchanged from the repo's existing tests/fixtures/image-tools/bayer.dng — a real
// DNG, sha256 af0931db… — never served by the landing): 12,691 B, little-endian TIFF, single IFD0
// (offset 8, 23 entries, next IFD 0, no SubIFD/preview), DNGVersion tag 50706 bytes 1,4,0,0,
// 96 × 64, 16-bit, Compression 1, Photometric 32803 (CFA), pattern 2 × 2 [0,1,1,2] (R,G,G,B),
// Orientation 1, WhiteLevel 4095, strip offset 403 / 12,288 B. Raw CFA bands (constant all rows):
// x0–31 R3600 G500 B400; x32–63 R620 G3400 B370; x64–95 R400 G600 B3300.
// Probe (.scratch/dng-to-webp-probe/probe.mjs, repo @imagemagick/magick-wasm x86 build, mirroring
// image-codecs.ts: TIFF/DNGVersion identify, DNG-pinned ping/read with frameCount 1 and the
// use-camera-wb define only, autoOrient, ICC->sRGB branch (not exercised: no ICC, already sRGB),
// strip, depth 8, resizeConversion fit-inside, prepareOutput WebP exactly — image.quality =
// quality ?? 100, lossless define only when quality is undefined, method 3, no alpha removal —
// plus RIFF/WEBP verifyOutput): developed band interiors [255,0,95] / [0,255,0] / [0,125,255];
// join columns at y=32 x31 [135,73,78], x32 [0,255,161], x63 [85,255,0], x64 [23,115,79].
// Variant WITHOUT use-camera-wb produced identical pixels (AsShotNeutral 1,1,1).
// Blank quality -> 142 B WebP, VP8L chunk, 96 × 64, no alpha, every pixel identical to the
// developed mirror (max difference 0, 6144/6144 pixels equal). Width 48 blank -> 48 × 32 px,
// 292 B VP8L, band centres unchanged. Typed quality 75 -> 258 B WebP starting "VP8 " (lossy):
// band centres moved by at most 1, interior maximum 10 away from the join columns, but the
// eight join columns (x30–33, x62–65) reached a maximum change of 100 (whole-picture mean
// 2.683 per channel). Typed quality 100 -> 506 B "VP8 ", interior maximum 3 but join maximum
// still 99: a typed 100 is the lossy encoder, not a lossless switch. Exact encoded byte counts
// are probe measurements for this flat picture and are quoted on the landing, not asserted
// byte-for-byte here; the live runs assert chunk, dimensions and pixels instead.
//
// Engine note: decoding/encoding is the MagickWASM worker in image-codecs.ts, not native browser
// image decode, so native WebP/DNG support does not gate the conversion result. RAW development
// in that worker is slow work, hence the generous timeouts below.
const dngFixture = fileURLToPath(new URL('./fixtures/examples/dng-to-webp/bayer.dng', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

// Little-endian IFD0 entry lookup for the fixture self-checks.
function tiffTag(bytes: Buffer, tag: number) {
  const count = bytes.readUInt16LE(8);
  for (let i = 0; i < count; i++) {
    const e = 10 + i * 12;
    if (bytes.readUInt16LE(e) === tag) return { type: bytes.readUInt16LE(e + 2), count: bytes.readUInt32LE(e + 4), at: e };
  }
  return undefined;
}

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Probe-proven lossy tolerance: at typed quality 75 the largest per-channel deviation away
// from the join columns was 10 (band centres themselves moved by at most 1); the join columns
// reached 100 and are never asserted tightly. Sampled live pixels are band interiors only.
const TOL = 10;
async function expectPixelWithin(buffer: Buffer, x: number, y: number, expected: number[]) {
  const got = await pixel(buffer, x, y);
  for (let channel = 0; channel < 4; channel += 1) {
    expect(Math.abs(got[channel] - expected[channel]), `pixel ${x},${y} channel ${channel}: got ${got}, expected ~${expected}`).toBeLessThanOrEqual(TOL);
  }
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert DNG to WebP"; [data-wb-run] is the WorkbenchWorkflow
// selector and does not exist on this page. The locator therefore accepts either attribute,
// leading with [data-wb-run] as requested.
function runButton(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

async function convert(page: Page, filename: string) {
  await runButton(page).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 240_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('dng-to-webp landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/dng-to-webp/');
});

test('dng-to-webp test fixture runs through the real controls: blank-quality VP8L exact, width fit exact, typed quality 75 lossy within probe tolerance', async ({ page }) => {
  test.setTimeout(360_000);
  await page.goto('/image-tools/dng-to-webp/');
  await page.locator('input[type=file]').setInputFiles(dngFixture);

  // Defaults (size and quality blank): lossless VP8L, dimensions unchanged, every sampled
  // pixel exact against the developed mirror — interiors and join columns alike.
  const full = await convert(page, 'bayer.webp');
  expect(full.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(full.subarray(8, 12).toString('ascii')).toBe('WEBP');
  expect(full.subarray(12, 16).toString('ascii')).toBe('VP8L');
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'webp', width: 96, height: 64, hasAlpha: false });
  expect(await pixel(full, 16, 32)).toEqual([255, 0, 95, 255]);
  expect(await pixel(full, 48, 32)).toEqual([0, 255, 0, 255]);
  expect(await pixel(full, 80, 32)).toEqual([0, 125, 255, 255]);
  expect(await pixel(full, 31, 32)).toEqual([135, 73, 78, 255]); // join blend, still exact losslessly
  expect(await pixel(full, 32, 32)).toEqual([0, 255, 161, 255]);
  expect(await pixel(full, 63, 32)).toEqual([85, 255, 0, 255]);
  expect(await pixel(full, 64, 32)).toEqual([23, 115, 79, 255]);

  // Width only (quality still blank): fits proportionally to 48 × 32 px, VP8L, centres exact.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('48');
  const fitted = await convert(page, 'bayer.webp');
  expect(fitted.subarray(12, 16).toString('ascii')).toBe('VP8L');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 32, hasAlpha: false });
  expect(await pixel(fitted, 8, 16)).toEqual([255, 0, 95, 255]);
  expect(await pixel(fitted, 24, 16)).toEqual([0, 255, 0, 255]);
  expect(await pixel(fitted, 40, 16)).toEqual([0, 125, 255, 255]);

  // Typed quality 75: lossy "VP8 " chunk. Assert the probe-proven tolerance, not exact lossy
  // bytes: band centres within the probe interior maximum of 10 per channel, while a join
  // pixel moves by more than 16 in at least one channel (probe: 81, 30 and 62 at (32, 32)).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('');
  await page.getByLabel(/WebP quality/i).fill('75');
  const lossy = await convert(page, 'bayer.webp');
  expect(lossy.subarray(12, 16).toString('ascii')).toBe('VP8 ');
  await expect(sharp(lossy).metadata()).resolves.toMatchObject({ format: 'webp', width: 96, height: 64, hasAlpha: false });
  await expectPixelWithin(lossy, 16, 32, [255, 0, 95, 255]);
  await expectPixelWithin(lossy, 48, 32, [0, 255, 0, 255]);
  await expectPixelWithin(lossy, 80, 32, [0, 125, 255, 255]);
  const joinGot = await pixel(lossy, 32, 32);
  const joinDev = Math.max(...joinGot.map((value, channel) => Math.abs(value - [0, 255, 161, 255][channel])));
  expect(joinDev).toBeGreaterThan(16);
});

test('dng-to-webp refusals: bad bytes and PNG bytes named .dng are refused with no download', async ({ page }) => {
  test.setTimeout(360_000);

  // Plain text named .dng has no TIFF header and fails identification as unreadable.
  await page.goto('/image-tools/dng-to-webp/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.dng', mimeType: 'image/x-adobe-dng', buffer: Buffer.from('not a dng file at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.webp/ })).toHaveCount(0);

  // Genuine PNG bytes named .dng identify as PNG, not the expected DNG, and get the same refusal.
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
  await page.goto('/image-tools/dng-to-webp/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.dng', mimeType: 'image/x-adobe-dng', buffer: png });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.webp/ })).toHaveCount(0);

  // A synthetic TIFF header (header bytes only, no image data) with CFA photometric and 16-bit
  // samples but no DNGVersion tag is not identified as DNG; the TIFF survey routes it to the
  // 8-bit TIFF refusal instead of the generic unreadable message.
  const header = Buffer.alloc(8 + 2 + 4 * 12 + 4);
  header.write('II*\0', 0, 'latin1');
  header.writeUInt32LE(8, 4);
  header.writeUInt16LE(4, 8);
  const entries: Array<[number, number, number, number]> = [
    [256, 4, 1, 96],
    [257, 4, 1, 64],
    [258, 3, 1, 16],
    [262, 3, 1, 32803],
  ];
  entries.forEach(([tag, type, count, value], i) => {
    const at = 10 + i * 12;
    header.writeUInt16LE(tag, at);
    header.writeUInt16LE(type, at + 2);
    header.writeUInt32LE(count, at + 4);
    if (type === 3) header.writeUInt16LE(value, at + 8);
    else header.writeUInt32LE(value, at + 8);
  });
  await page.goto('/image-tools/dng-to-webp/');
  await page.locator('input[type=file]').setInputFiles({ name: 'cfa.dng', mimeType: 'image/x-adobe-dng', buffer: header });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Only 8-bit RGB or RGBA TIFF files are supported. Convert this file to 8-bit RGB first and try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.webp/ })).toHaveCount(0);

  // Dropped as UI-unreachable (no live assertion):
  // - the shared 'sequence' refusal can only trigger when sequence bytes (avis/acTL brands) are
  //   misnamed .dng; the input stage accepts only .dng names/DNG mime types, and the message text
  //   refers to still PNG/AVIF/HEIC images, not to DNG input, so no DNG path reaches it.
  // - running with no file selected cannot be triggered from the tool stage: the run button sits
  //   inside the workspace, which stays hidden until a file is chosen, so the workflow's
  //   minimum-files guard is UI-unreachable here (the landing quotes only reachable refusals).
  await page.goto('/app/dng-to-webp/');
  await expect(runButton(page)).toBeHidden();
});

test('dng-to-webp landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/dng-to-webp/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for dng-to-webp stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/dng-to-webp/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dw-steps')).toHaveCount(0);
});
