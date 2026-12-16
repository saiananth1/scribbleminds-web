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
// Probe (.scratch/dng-to-jpg-probe/probe.mjs + probe-log.txt, repo @imagemagick/magick-wasm x86 build,
// mirroring image-codecs.ts: TIFF/DNGVersion identify, DNG-pinned ping/read with frameCount 1 and the
// use-camera-wb define, autoOrient, ICC->sRGB branch (not exercised: no ICC, already sRGB), strip,
// depth 8, resizeConversion fit-inside Lanczos, then the JPG branch of prepareOutput lines 262-265:
// backgroundColor MagickColors.White, alpha(AlphaAction.Remove), quality = quality ?? 92, and no
// subsampling or progressive setting in code): decoded band interiors [255,0,95] / [0,255,0] /
// [0,125,255]; join columns x31 [135,73,78], x32 [0,255,161], x63 [85,255,0], x64 [23,115,79] at
// y=32. Probe variant WITHOUT use-camera-wb produced identical pixels (0 of 6,144 differing), so no
// white-balance effect is claimed. Default (blank size/quality) probe JPG: 1,421 B, SOF0 baseline with
// 1×1 sampling on all three components, 96 × 64, no alpha/profile; centres (16,32)/(48,32)/(80,32) =
// [255,0,94]/[0,255,1]/[0,125,254] (within 1 of decoded), but whole-picture max deviation 27 (mean
// 0.667) and max 16 even outside the eight join columns (x30–33, x62–65; per-column maxima
// 16,21,21,21,5,27,23,19). Width 48 -> 48 × 32, 692 B, centres near [255,0,94]/[1,254,3]/[0,125,254].
// Quality 75 -> 659 B, SOF0 with 2×2 sampling on component 1 and 1×1 on the others (encoder-chosen;
// code sets none), centres within 1 of decoded at the exact sampled points but whole-picture max 95
// (mean 3.288). The developed fixture reported no alpha, so the white background compositing branch
// had nothing to composite in the probe; only the coded setting is claimed.
// Equivalence: Node probe uses the repo x86 WASM bytes; byte-for-byte browser equality is not proven,
// so byte lengths below are ranges around the probe lengths (as in cr2-to-jpg-landing.spec.ts) and
// pixels are asserted at band centres only, within tolerance of the developed values. Join columns
// are never asserted tightly.
//
// Engine note: decoding/encoding is the MagickWASM worker in image-codecs.ts, not native browser
// image decode, so native DNG/JPG support does not gate the conversion result. RAW development in
// that worker is slow work, hence the generous timeouts below.
const dngFixture = fileURLToPath(new URL('./fixtures/examples/dng-to-jpg/bayer.dng', import.meta.url));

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

// Centre-pixel tolerances: at the coded default quality the probe centres deviated at most 1 per
// channel from the developed values; tolerance 4 leaves room for a WASM-build rounding difference.
// Quality 75 and the resized fit allow 6 (probe fitted centre dev reached 3).
async function expectPixelWithin(buffer: Buffer, x: number, y: number, expected: number[], tol: number) {
  const got = await pixel(buffer, x, y);
  for (let channel = 0; channel < 4; channel += 1) {
    expect(Math.abs(got[channel] - expected[channel]), `pixel ${x},${y} channel ${channel}: got ${got}, expected ~${expected}`).toBeLessThanOrEqual(tol);
  }
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert DNG to JPG"; [data-wb-run] is the WorkbenchWorkflow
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

test('dng-to-jpg landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/dng-to-jpg/');
});

test('dng-to-jpg test fixture runs through the real controls: JPG format, dimensions, centre pixels within tolerance, width fit, quality 75', async ({ page }) => {
  test.setTimeout(360_000);
  await page.goto('/image-tools/dng-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(dngFixture);

  // Defaults (size and quality blank = coded quality 92): JPEG at the developed 96 × 64 size.
  // Probe length 1,421 B; asserted as a range because Node-probe byte equality is not proven.
  // Band centres within 4 per channel of the developed values (probe centres moved by at most 1);
  // join columns are deliberately not asserted tightly (probe whole-picture max was 27).
  const full = await convert(page, 'bayer.jpg');
  expect(full.length).toBeGreaterThan(1_000);
  expect(full.length).toBeLessThan(2_000);
  expect(full.subarray(0, 3).toString('hex')).toBe('ffd8ff'); // JPEG SOI + first marker, as verifyOutput's identify check expects
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 96, height: 64, hasAlpha: false, channels: 3 });
  await expectPixelWithin(full, 16, 32, [255, 0, 95, 255], 4);
  await expectPixelWithin(full, 48, 32, [0, 255, 0, 255], 4);
  await expectPixelWithin(full, 80, 32, [0, 125, 255, 255], 4);

  // Width only: fits proportionally to 48 × 32 px (probe 692 B); scaled centres stay within 6
  // (probe fitted centres deviated at most 3 from the developed band interiors).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('48');
  const fitted = await convert(page, 'bayer.jpg');
  expect(fitted.length).toBeGreaterThan(450);
  expect(fitted.length).toBeLessThan(950);
  expect(fitted.subarray(0, 3).toString('hex')).toBe('ffd8ff');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 48, height: 32, hasAlpha: false });
  await expectPixelWithin(fitted, 8, 16, [255, 0, 95, 255], 6);
  await expectPixelWithin(fitted, 24, 16, [0, 255, 0, 255], 6);
  await expectPixelWithin(fitted, 40, 16, [0, 125, 255, 255], 6);

  // Typed quality 75 at full size: same coded branch, probe 659 B with much larger join-column
  // movement (whole-picture max 95). Exact centres stayed within 1 in the probe; asserted within 6.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('');
  await page.getByRole('spinbutton', { name: 'JPG quality', exact: true }).fill('75');
  const q75 = await convert(page, 'bayer.jpg');
  expect(q75.length).toBeGreaterThan(450);
  expect(q75.length).toBeLessThan(950);
  expect(q75.length).toBeLessThan(full.length);
  expect(q75.subarray(0, 3).toString('hex')).toBe('ffd8ff');
  await expect(sharp(q75).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 96, height: 64, hasAlpha: false });
  await expectPixelWithin(q75, 16, 32, [255, 0, 95, 255], 6);
  await expectPixelWithin(q75, 48, 32, [0, 255, 0, 255], 6);
  await expectPixelWithin(q75, 80, 32, [0, 125, 255, 255], 6);
});

test('dng-to-jpg refusals: bad bytes and PNG bytes named .dng are refused with no download', async ({ page }) => {
  test.setTimeout(360_000);

  // Plain text named .dng has no TIFF header and fails identification as unreadable.
  await page.goto('/image-tools/dng-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.dng', mimeType: 'image/x-adobe-dng', buffer: Buffer.from('not a dng file at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.jpg/ })).toHaveCount(0);

  // Genuine PNG bytes named .dng identify as PNG, not the expected DNG, and get the same refusal.
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
  await page.goto('/image-tools/dng-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.dng', mimeType: 'image/x-adobe-dng', buffer: png });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.jpg/ })).toHaveCount(0);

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
  await page.goto('/image-tools/dng-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'cfa.dng', mimeType: 'image/x-adobe-dng', buffer: header });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Only 8-bit RGB or RGBA TIFF files are supported. Convert this file to 8-bit RGB first and try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.jpg/ })).toHaveCount(0);

  // Dropped as UI-unreachable (no live assertion):
  // - the shared 'sequence' refusal can only trigger when sequence bytes (avis/acTL brands) are
  //   misnamed .dng; the input stage accepts only .dng names/DNG mime types, and the message text
  //   refers to still PNG/AVIF/HEIC images, not to DNG input, so no DNG path reaches it.
  // - running with no file selected cannot be triggered from the tool stage: the run button sits
  //   inside the workspace, which stays hidden until a file is chosen, so the workflow's
  //   minimum-files guard is UI-unreachable here (the landing quotes only reachable refusals).
  // - the 'settings' and dimension-cap refusals are documented in the landing from the coded
  //   limits but not replayed live: no verified control path / over-cap DNG fixture exists in
  //   the repo, and a synthetic over-cap DNG must not be fabricated to trigger them.
  await page.goto('/app/dng-to-jpg/');
  await expect(runButton(page)).toBeHidden();
});

test('dng-to-jpg landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/dng-to-jpg/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for dng-to-jpg stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/dng-to-jpg/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dj-steps')).toHaveCount(0);
});
