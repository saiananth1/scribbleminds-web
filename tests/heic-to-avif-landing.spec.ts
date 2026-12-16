import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: tests/fixtures/examples/heic-to-avif/still.heic is a byte-for-byte copy of the repo's real
// tests/fixtures/image-tools/still.heic (514 B, 48 × 24 px, major brand 'heic', compatible brands
// mif1/MiPr/miaf/MiHB/heic, no alpha, no ICC). No HEIC bytes were fabricated for this pair.
// Probe (.scratch/heic-to-avif-probe/probe.mjs, repo @imagemagick/magick-wasm x86 build, mirroring
// image-codecs.ts: ftyp brand identify with sequence brands avis/hevc/hevx/msf1 refused first and
// still brands heic/heix/heim/heis/hevm/hevs accepted, mif1 alone unidentified, HEIC-pinned ping/read
// with frameCount 1, autoOrient, ICC->sRGB branch, strip, depth 8, resizeConversion fit-inside,
// prepareOutput AVIF quality = quality ?? 85 with no speed or lossless define, AVIF write + brand
// verify): default AVIF 361 B, brand 'avif', 48 × 24 px, no alpha; full-image deviation vs the
// HEIC-decoded mirror max 3 per RGB channel (mean 0.128). Width 24 -> 24 × 12 px, 361 B.
// Quality 100 -> max deviation 1 (mean 0.037); quality 50 -> max 4 (mean 0.454): quality 100 is not
// exact on this picture, matching the code (no lossless branch for AVIF). The phone-size mirror
// (4032 × 3024 px, 1,033,000 B, EXIF+ICC+XMP present) wrote an 831,105 B AVIF with no EXIF/ICC.
// Browser assertions below use a per-channel tolerance of 4, the largest deviation the probe measured
// across the probed qualities (default 85 reached 3); exact encoded byte counts are not asserted
// (recorded in the probe log as a quantity not proven identical across runtimes).
//
// Engine note: decoding/encoding is the MagickWASM worker in image-codecs.ts, not native browser
// image decode, so native HEIC/AVIF support does not gate the conversion result.
const stillHeic = fileURLToPath(new URL('./fixtures/examples/heic-to-avif/still.heic', import.meta.url));
const sourceHeic = fileURLToPath(new URL('./fixtures/image-tools/still.heic', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

// Decoded-HEIC reference pixels from the probe mirror (PNG transport after strip/depth 8):
// left half (219,35,35), near-white strip (255,255,253) at x 24–31, white from x 32.
async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Probe-proven tolerance: at the coded default quality the largest per-channel deviation over the
// whole 48 × 24 picture was 3 (quality 50 reached 4; quality 100 reached 1). Sampled browser pixels
// are therefore asserted within 4 per channel, never exactly.
const TOL = 4;
async function expectPixelWithin(buffer: Buffer, x: number, y: number, expected: number[]) {
  const got = await pixel(buffer, x, y);
  for (let channel = 0; channel < 4; channel += 1) {
    expect(Math.abs(got[channel] - expected[channel]), `pixel ${x},${y} channel ${channel}: got ${got}, expected ~${expected}`).toBeLessThanOrEqual(TOL);
  }
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert HEIC to AVIF"; [data-wb-run] is the WorkbenchWorkflow
// selector and does not exist on this page. The locator therefore accepts either attribute,
// leading with [data-wb-run] as requested.
function runButton(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

async function convert(page: Page, filename: string) {
  await runButton(page).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 180_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('heic-to-avif landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/heic-to-avif/');
});

test('heic-to-avif test fixture runs through the real controls: AVIF brand, dimensions, pixels within probe tolerance, width fit, quality 100', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/heic-to-avif/');
  await page.locator('input[type=file]').setInputFiles(stillHeic);

  // Defaults (size and quality blank = coded quality 85): lossy pixels within the probe maximum.
  const full = await convert(page, 'still.avif');
  expect(full.subarray(8, 12).toString('ascii')).toBe('avif'); // ftyp major brand, as verifyOutput checks
  await expect(sharp(full).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 48, height: 24, hasAlpha: false });
  await expectPixelWithin(full, 0, 0, [219, 35, 35, 255]);
  await expectPixelWithin(full, 8, 12, [219, 35, 35, 255]);
  await expectPixelWithin(full, 24, 12, [255, 255, 253, 255]);
  await expectPixelWithin(full, 40, 12, [255, 255, 255, 255]);

  // Quality 100 is wired through the same branch (no lossless switch in code); probe maximum was 1,
  // asserted here within the same tolerance of 4. Clear it afterwards.
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('100');
  const q100 = await convert(page, 'still.avif');
  expect(q100.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(q100).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 48, height: 24 });
  await expectPixelWithin(q100, 8, 12, [219, 35, 35, 255]);
  await expectPixelWithin(q100, 24, 12, [255, 255, 253, 255]);
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('');

  // Width only: fits proportionally to 24 × 12 px, zones intact within tolerance.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('24');
  const fitted = await convert(page, 'still.avif');
  expect(fitted.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 24, height: 12 });
  await expectPixelWithin(fitted, 4, 6, [219, 35, 35, 255]);
  await expectPixelWithin(fitted, 20, 6, [255, 255, 255, 255]);
});

test('heic-to-avif refusals: non-HEIC bytes named .heic and a sequence brand are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Plain text named .heic carries no accepted HEIC brand and is refused as unreadable.
  await page.goto('/image-tools/heic-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.heic', mimeType: 'image/heic', buffer: Buffer.from('not a heic file at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Genuine PNG bytes named .heic identify as PNG, not the expected HEIC, and get the same refusal.
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
  await page.goto('/image-tools/heic-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.heic', mimeType: 'image/heic', buffer: png });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // The real fixture with its major brand patched to a sequence brand is refused before decoding.
  const sequence = Buffer.from(await readFile(stillHeic));
  sequence.write('avis', 8, 'ascii'); // major brand in the ftyp box read by the identifier
  await page.goto('/image-tools/heic-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'sequence.heic', mimeType: 'image/heic', buffer: sequence });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run button sits
  // inside the workspace, which stays hidden until a file is chosen (UI-unreachable, no assertion).
  await page.goto('/app/heic-to-avif/');
  await expect(runButton(page)).toBeHidden();
});

test('heic-to-avif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/heic-to-avif/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for heic-to-avif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/heic-to-avif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ba-steps')).toHaveCount(0);
});
