import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-built by .scratch/ico-to-avif-probe/probe.mjs, ICONDIR header + 16-byte entries
// embedding PNGs made with sharp; never served by the landing):
// multi.ico  — 517 B, count 3: 16×16 solid (220,36,34,255) @54+107 B, 48×48 green quadrants
//   @161+209 B (alpha 255 TL / 128 TR / 0 BL, yellow BR), 32×32 solid (34,84,220,255) @370+147 B.
//   The largest directory entry is the middle one (index 1).
// single.ico — 152 B, count 1: 24×24 RGBA PNG @22+130 B, left half (140,60,200,255), right (20,120,200,255).
// Probe (repo @imagemagick/magick-wasm x86 build, mirroring image-codecs.ts: identify reserved 0 /
// type 1 / count > 0, largestIcoEntry directory scan, ICO-pinned ping/read with frameCount 1 and
// frameIndex = largest entry, validateFrames, autoOrient, ICC->sRGB branch, strip, depth 8,
// resizeConversion fit-inside, prepareOutput AVIF quality = quality ?? 85 with no speed or lossless
// define, AVIF write + brand verify): multi -> 488 B AVIF, brand 'avif', 48×48 px, alpha present;
// full-image deviation vs the chosen 48 entry max 1 per channel (mean 0.250), max alpha change 0.
// Width 24 -> 24×24 px, 569 B. Quality 100 -> max deviation 1; quality 50 -> max 1 as well (488 B at
// 85, 473 B at 100, 489 B at 50): quality 100 is not exact on this picture, matching the code (no
// lossless branch for AVIF). Reversed entry order (32,48,16) picked the same 48 entry; a separate
// equal-area tie pair (two 32×32 entries) decoded whichever colour was stored first. A diagnostic
// read without frameIndex exposed all 3 entries in file order. Single -> 468 B AVIF, 24×24 px,
// alpha channel present although every alpha byte is 255, max deviation 1.
// Browser assertions below use a per-channel tolerance of 4, generous headroom over the probe-proven
// maximum of 1 at the default quality; exact encoded byte counts are not asserted (recorded in the
// probe log as a quantity not proven identical across runtimes), so Chromium assertions are never weakened.
//
// Engine note: decoding/encoding is the MagickWASM worker in image-codecs.ts, not native browser
// image decode, so native AVIF/ICO support does not gate the conversion result.
const multiIco = fileURLToPath(new URL('./fixtures/examples/ico-to-avif/multi.ico', import.meta.url));
const singleIco = fileURLToPath(new URL('./fixtures/examples/ico-to-avif/single.ico', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

interface IcoEntry {
  width: number;
  height: number;
  bytesInRes: number;
  offset: number;
}

// ICONDIR: reserved u16 @0, type u16 @2, count u16 @4, then count × 16-byte entries
// (bWidth @+0, bHeight @+1 with 0 meaning 256, dwBytesInRes u32 @+8, dwImageOffset u32 @+12).
function icoEntries(bytes: Buffer): IcoEntry[] {
  const count = bytes.readUInt16LE(4);
  return Array.from({ length: count }, (_, i) => {
    const o = 6 + i * 16;
    return {
      width: bytes[o] || 256,
      height: bytes[o + 1] || 256,
      bytesInRes: bytes.readUInt32LE(o + 8),
      offset: bytes.readUInt32LE(o + 12),
    };
  });
}

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Probe-proven tolerance: at the coded default quality the largest per-channel deviation over the
// whole chosen entries was 1 (alpha exact); quality 100 and 50 also reached 1. Sampled browser
// pixels are therefore asserted within 4 per channel, never exactly.
const TOL = 4;
async function expectPixelWithin(buffer: Buffer, x: number, y: number, expected: number[]) {
  const got = await pixel(buffer, x, y);
  for (let channel = 0; channel < 4; channel += 1) {
    expect(Math.abs(got[channel] - expected[channel]), `pixel ${x},${y} channel ${channel}: got ${got}, expected ~${expected}`).toBeLessThanOrEqual(TOL);
  }
}

// This slug is a BrowserWorkflow tool (conversionDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert ICO to AVIF"; [data-wb-run] is the WorkbenchWorkflow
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

test('ico-to-avif landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/ico-to-avif/');
});

test('ico-to-avif multi-entry fixture runs through the real controls: chosen entry dims, AVIF brand, pixels within probe tolerance, width fit, quality 100', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/ico-to-avif/');
  await page.locator('input[type=file]').setInputFiles(multiIco);

  // Defaults (size and quality blank = coded quality 85): the middle 48×48 entry, not the
  // first (16) or last (32), with its green/yellow quadrants and alpha within tolerance.
  const full = await convert(page, 'multi.avif');
  expect(full.subarray(8, 12).toString('ascii')).toBe('avif'); // ftyp major brand, as verifyOutput checks
  await expect(sharp(full).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 48, height: 48, hasAlpha: true });
  await expectPixelWithin(full, 12, 12, [36, 180, 90, 255]);
  await expectPixelWithin(full, 36, 12, [36, 180, 90, 128]);
  await expectPixelWithin(full, 36, 36, [240, 200, 40, 255]);
  // Fully transparent quadrant: alpha is the claim (probe read alpha 0 exactly); RGB under
  // alpha 0 is not asserted, as some encoders may rewrite colour that cannot be seen.
  const transparent = await pixel(full, 12, 36);
  expect(transparent[3]).toBeLessThanOrEqual(TOL);

  // Quality 100 is wired through the same branch (no lossless switch in code); probe maximum was 1,
  // asserted here within the same tolerance of 4. Clear it afterwards.
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('100');
  const q100 = await convert(page, 'multi.avif');
  expect(q100.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(q100).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 48, height: 48 });
  await expectPixelWithin(q100, 12, 12, [36, 180, 90, 255]);
  await expectPixelWithin(q100, 36, 36, [240, 200, 40, 255]);
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('');

  // Width only: fits the chosen entry proportionally to 24 × 24 px. The transparent quadrant's
  // scaled centre is not asserted for RGB (probe read 0,0,0,0 there after resizing).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('24');
  const fitted = await convert(page, 'multi.avif');
  expect(fitted.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 24, height: 24 });
  await expectPixelWithin(fitted, 6, 6, [36, 180, 90, 255]);
  await expectPixelWithin(fitted, 18, 6, [36, 180, 90, 128]);
  await expectPixelWithin(fitted, 18, 18, [240, 200, 40, 255]);
});

test('ico-to-avif single-entry fixture runs through the real controls at its own size', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/ico-to-avif/');
  await page.locator('input[type=file]').setInputFiles(singleIco);

  const out = await convert(page, 'single.avif');
  expect(out.subarray(8, 12).toString('ascii')).toBe('avif');
  // The embedded PNG is RGBA with every alpha byte 255; the probe AVIF still reported an alpha channel.
  await expect(sharp(out).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 24, height: 24, hasAlpha: true });
  await expectPixelWithin(out, 6, 12, [140, 60, 200, 255]);
  await expectPixelWithin(out, 18, 12, [20, 120, 200, 255]);
});

test('ico-to-avif refusals: non-ICO and CUR bytes named .ico are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Plain text named .ico fails the ICONDIR identifier and is refused as unreadable.
  await page.goto('/image-tools/ico-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.ico', mimeType: 'image/x-icon', buffer: Buffer.from('not an ico file at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Genuine PNG bytes named .ico identify as PNG, not the expected ICO, and get the same refusal.
  const png = await sharp({ create: { width: 8, height: 8, channels: 4, background: { r: 12, g: 34, b: 56, alpha: 1 } } }).png().toBuffer();
  await page.goto('/image-tools/ico-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.ico', mimeType: 'image/x-icon', buffer: png });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // CUR bytes (ICONDIR type 2 instead of 1) are refused at the identifier even under a .ico name:
  // the probe's pinned decode could read them, but the code's identify() never lets them reach it.
  const cur = Buffer.from(await readFile(multiIco));
  cur.writeUInt16LE(2, 2);
  await page.goto('/image-tools/ico-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'cursor.ico', mimeType: 'image/x-icon', buffer: cur });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Dropped as UI-unreachable (no live assertion):
  // - the dimension refusal would need a largest entry over 4,096 px per side or 12.5 MP; ICO
  //   directory sizes max out at 256 px per side and a PNG entry that large is impractical as a
  //   test fixture, so the landing quotes the message without a live run reaching it.
  // - running with no file selected cannot be triggered from the tool stage: the run button sits
  //   inside the workspace, which stays hidden until a file is chosen, so the workflow's
  //   minimum-files guard is UI-unreachable here (the landing quotes only reachable refusals).
  await page.goto('/app/ico-to-avif/');
  await expect(runButton(page)).toBeHidden();
});

test('ico-to-avif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/ico-to-avif/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for ico-to-avif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/ico-to-avif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ia-steps')).toHaveCount(0);
});
