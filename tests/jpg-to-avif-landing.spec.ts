import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (built by .scratch/jpg-to-avif-probe/probe.mjs, sharp raw buffers encoded as JPEG
// quality 90 with 4:2:0 chroma subsampling; never served by the landing):
// bands.jpg — sequential (SOF0), 64 × 32 px, 310 B. Zones: (220,36,34), (34,84,220),
//   (36,180,90); right band top (240,200,40) / bottom (30,30,34).
// progressive.jpg — same raw picture, progressive (SOF2), 64 × 32 px, 544 B.
// oriented.jpg — stored 64 × 32 px, 984 B, EXIF orientation 6 (sharp withMetadata also adds an
//   ICC profile and EXIF block). Stored quadrants: red TL, blue TR, green BL, yellow BR.
// Probe (repo @imagemagick/magick-wasm x86 build, mirroring image-codecs.ts: identify FF D8 FF,
// JPEG-pinned ping/read with frameCount 1, autoOrient, ICC->sRGB transform with the repo sRGB
// profile bytes when an ICC profile is present, strip, depth 8, resizeConversion fit-inside,
// prepareOutput AVIF quality = quality ?? 85 with no speed or lossless define, AVIF write + brand
// verify): bands default AVIF 365 B, brand 'avif', 64 × 32 px, no alpha. Decoded-JPG interiors
// were (220,36,34), (35,85,220), (36,181,90), (240,200,40), (30,29,34); AVIF interiors matched
// those except yellow blue 41 (max interior deviation 1). Whole-picture deviation vs the decoded
// JPG was max 35 (mean 2.712), concentrated at the band corner junction; first-generation loss vs
// the intended raw colours was max 58 (mean 2.917). Width 32 -> 32 × 16 px, 355 B.
// Quality 100 -> whole max 32 (mean 2.660, 371 B); quality 50 -> whole max 41 (mean 3.074, 351 B):
// quality 100 is not exact on this picture, matching the code (no lossless branch for AVIF).
// Oriented fixture: autoOrient 64 × 32 -> 32 × 64 px; decoded display quadrants TL green
// (36,181,90), TR red (220,36,34), BL yellow (240,200,40), BR blue (35,85,220); 423 B AVIF at
// 32 × 64 px with interior deviation vs decoded JPG at most 2 (whole max 55 at the centre junction).
// Progressive fixture decoded to the same sampled interiors and a 365 B AVIF at 64 × 32 px.
// FF D8 FF followed by filler failed the mirrored read step (insufficient image data).
// Browser assertions below sample interior points only (all at least 8 px from a colour edge) and
// use a per-channel tolerance of 4 against the probe's decoded-JPG reference values: wider than
// the probe-proven interior maxima (1 for bands, 2 for oriented) so encoder runtime variance
// cannot flip a zone assertion, while edge/junction pixels are never asserted. Exact encoded
// byte counts are not asserted (recorded in the probe log as a quantity not proven identical
// across runtimes), so Chromium assertions are never weakened.
//
// Engine note: decoding/encoding is the MagickWASM worker in image-codecs.ts, not native browser
// image decode, so native AVIF/JPEG support does not gate the conversion result.
const bandsJpg = fileURLToPath(new URL('./fixtures/examples/jpg-to-avif/bands.jpg', import.meta.url));
const progressiveJpg = fileURLToPath(new URL('./fixtures/examples/jpg-to-avif/progressive.jpg', import.meta.url));
const orientedJpg = fileURLToPath(new URL('./fixtures/examples/jpg-to-avif/oriented.jpg', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

// Walk JPEG markers until SOS and report the start-of-frame marker in the header.
function jpegSof(bytes: Buffer): string {
  let off = 2;
  while (off + 3 < bytes.length) {
    if (bytes[off] !== 0xff) return `no-marker-at-${off}`;
    const marker = bytes[off + 1];
    if (marker === 0xda) return 'SOS';
    if (marker === 0xc0) return 'SOF0';
    if (marker === 0xc2) return 'SOF2';
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { off += 2; continue; }
    const len = bytes.readUInt16BE(off + 2);
    if (len < 2) return `bad-len-at-${off}`;
    off += 2 + len;
  }
  return 'end';
}

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Probe-proven decoded-JPG interior references (Magick mirror, after autoOrient/strip/depth 8).
const TOL = 4;
async function expectPixelWithin(buffer: Buffer, x: number, y: number, expected: number[]) {
  const got = await pixel(buffer, x, y);
  for (let channel = 0; channel < 4; channel += 1) {
    expect(Math.abs(got[channel] - expected[channel]), `pixel ${x},${y} channel ${channel}: got ${got}, expected ~${expected}`).toBeLessThanOrEqual(TOL);
  }
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert JPG to AVIF"; [data-wb-run] is the WorkbenchWorkflow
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

test('jpg-to-avif landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/jpg-to-avif/');
});

test('jpg-to-avif test fixture runs through the real controls: AVIF brand, dimensions, pixels within probe tolerance, width fit, quality 100', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/jpg-to-avif/');
  await page.locator('input[type=file]').setInputFiles(bandsJpg);

  // Defaults (size and quality blank = coded quality 85): interior zones within tolerance of the
  // probe's decoded-JPG reference values (probe interior maximum deviation was 1).
  const full = await convert(page, 'bands.avif');
  expect(full.subarray(8, 12).toString('ascii')).toBe('avif'); // ftyp major brand, as verifyOutput checks
  const fullMeta = await sharp(full).metadata();
  expect(fullMeta).toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, hasAlpha: false });
  expect(fullMeta.exif).toBeFalsy();
  await expectPixelWithin(full, 8, 16, [220, 36, 34, 255]);
  await expectPixelWithin(full, 24, 16, [35, 85, 220, 255]);
  await expectPixelWithin(full, 40, 16, [36, 181, 90, 255]);
  await expectPixelWithin(full, 56, 8, [240, 200, 40, 255]);
  await expectPixelWithin(full, 56, 24, [30, 29, 34, 255]);

  // Quality 100 is wired through the same branch (no lossless switch in code); probe interiors
  // matched the decoded JPG exactly while the whole picture still differed by up to 32.
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('100');
  const q100 = await convert(page, 'bands.avif');
  expect(q100.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(q100).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32 });
  await expectPixelWithin(q100, 24, 16, [35, 85, 220, 255]);
  await expectPixelWithin(q100, 56, 8, [240, 200, 40, 255]);
  await expectPixelWithin(q100, 56, 24, [30, 29, 34, 255]);
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('');

  // Width only: fits proportionally to 32 × 16 px, zones intact within tolerance.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands.avif');
  expect(fitted.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 32, height: 16 });
  await expectPixelWithin(fitted, 4, 8, [220, 36, 34, 255]);
  await expectPixelWithin(fitted, 12, 8, [35, 85, 220, 255]);
  await expectPixelWithin(fitted, 20, 8, [36, 181, 90, 255]);
  await expectPixelWithin(fitted, 28, 4, [240, 200, 40, 255]);
  await expectPixelWithin(fitted, 28, 12, [30, 29, 34, 255]);
});

test('jpg-to-avif oriented fixture turns through the real controls: swapped dimensions and rotated quadrants', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/jpg-to-avif/');
  await page.locator('input[type=file]').setInputFiles(orientedJpg);

  // Stored 64 × 32 px with orientation 6 must download as displayed 32 × 64 px, with the stored
  // bottom-left (green) at display top-left etc. — direction, not just swapped numbers.
  const out = await convert(page, 'oriented.avif');
  expect(out.subarray(8, 12).toString('ascii')).toBe('avif');
  const meta = await sharp(out).metadata();
  expect(meta).toMatchObject({ mediaType: 'image/avif', width: 32, height: 64, hasAlpha: false });
  expect(meta.exif).toBeFalsy();
  await expectPixelWithin(out, 8, 16, [36, 181, 90, 255]);
  await expectPixelWithin(out, 24, 16, [220, 36, 34, 255]);
  await expectPixelWithin(out, 8, 48, [240, 200, 40, 255]);
  await expectPixelWithin(out, 24, 48, [35, 85, 220, 255]);
});

test('jpg-to-avif progressive fixture runs through the real controls at the same dimensions', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/jpg-to-avif/');
  await page.locator('input[type=file]').setInputFiles(progressiveJpg);

  const out = await convert(page, 'progressive.avif');
  expect(out.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(out).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, hasAlpha: false });
  await expectPixelWithin(out, 8, 16, [220, 36, 34, 255]);
  await expectPixelWithin(out, 24, 16, [35, 85, 220, 255]);
  await expectPixelWithin(out, 40, 16, [36, 181, 90, 255]);
  await expectPixelWithin(out, 56, 8, [240, 200, 40, 255]);
  await expectPixelWithin(out, 56, 24, [30, 29, 34, 255]);
});

test('jpg-to-avif refusals: non-JPG bytes named .jpg are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Plain text named .jpg fails the FF D8 FF signature identifier and is refused as unreadable.
  await page.goto('/image-tools/jpg-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a jpg file at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Genuine PNG bytes named .jpg identify as PNG, not the expected JPG, and get the same refusal.
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
  await page.goto('/image-tools/jpg-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.jpg', mimeType: 'image/jpeg', buffer: png });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // SOI bytes followed by filler pass identification but fail the JPEG read step in the probe;
  // the browser path refuses them with the same unreadable message and no download.
  await page.goto('/image-tools/jpg-to-avif/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'broken.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(64, 0x41)]),
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Dropped as UI-unreachable (no live assertion):
  // - the shared 'sequence' refusal can only trigger when non-JPG sequence bytes (avis/acTL
  //   brands) are misnamed .jpg; the input stage accepts only JPG names/JPEG mime types, and the
  //   message text refers to still PNG/AVIF/HEIC images, not to JPG input, so no JPG path reaches it.
  // - running with no file selected cannot be triggered from the tool stage: the run button sits
  //   inside the workspace, which stays hidden until a file is chosen, so the workflow's
  //   minimum-files guard is UI-unreachable here (the landing quotes only reachable refusals).
  await page.goto('/app/jpg-to-avif/');
  await expect(runButton(page)).toBeHidden();
});

test('jpg-to-avif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/jpg-to-avif/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for jpg-to-avif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/jpg-to-avif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ja-steps')).toHaveCount(0);
});
