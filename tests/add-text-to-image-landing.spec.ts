import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Worked example: the repo 120 × 80 px scene.png fixture with the text "Harbour".
// Processor (src/tools/suite/images-extras.ts, add-text-to-image): Size 6 on an 80 px
// tall picture -> fontPx max(12, round(80 × 0.06)) = 12 px, outline max(2, 12/12) = 2 px,
// bottom-center baseline y = 80 - 12 × 0.8 = 70.4 px, output 120 × 80 px named *-text.png.
// Probe mirrors in .scratch/add-text-to-image-probe/probe.mjs (sharp/SVG at the same
// geometry; glyphs differ from the browser canvas, so glyph pixels are asserted as ranges).
const fixtureScene = fileURLToPath(new URL('./fixtures/examples/add-text-to-image/scene.png', import.meta.url));
const fixtureBottom = fileURLToPath(new URL('./fixtures/examples/add-text-to-image/scene-text.png', import.meta.url));
const fixtureTop = fileURLToPath(new URL('./fixtures/examples/add-text-to-image/scene-text-top.png', import.meta.url));
const fixtureNoOutline = fileURLToPath(new URL('./fixtures/examples/add-text-to-image/scene-text-no-outline.png', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
  /entirely on your device/i,
  /100% local/i,
];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

// White = pure-white fill pixels (#ffffff default); dark = all channels < 130, which the
// source scene's bottom/top bands contain none of — dark pixels there are the outline stroke.
async function bandCounts(buffer: Buffer, y0: number, y1: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let white = 0;
  let dark = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < info.width; x++) {
      const o = (y * info.width + x) * 4;
      if (data[o] >= 250 && data[o + 1] >= 250 && data[o + 2] >= 250) white++;
      if (data[o] < 130 && data[o + 1] < 130 && data[o + 2] < 130) dark++;
    }
  }
  return { white, dark };
}

async function addText(page: Page, filename: string) {
  await page.locator('[data-wb-run]').click();
  // Workbench downloads are labelled "Download <filename>", not "Download image <filename>".
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

async function runAtDefaults(page: Page, text = 'Harbour') {
  await page.goto('/image-tools/add-text-to-image/');
  await page.locator('input[type=file]').setInputFiles(fixtureScene);
  await page.locator('[name="text"]').fill(text);
}

test('add-text-to-image landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/add-text-to-image/');
});

test('add-text-to-image fixture runs through the real controls: placement, outline, size clamp, fitting, refusals', async ({ page }) => {
  test.setTimeout(300_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  // Defaults at the registry values: Text empty, Size 6, Color #ffffff, bottom-center, outline on.
  await runAtDefaults(page);
  await expect(page.locator('[name="size"]')).toHaveValue('6');
  await expect(page.locator('[name="color"]')).toHaveValue('#ffffff');
  await expect(page.locator('[name="position"]')).toHaveValue('bottom-center');
  await expect(page.locator('[name="outline"]')).toBeChecked();

  // Bottom-center (the worked example): same 120 × 80 size, white glyphs + dark outline in the
  // bottom band only, picture pixels outside the band unchanged.
  const bottom = await addText(page, 'scene-text.png');
  await expect(sharp(bottom).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });
  expect(await pixel(bottom, 50, 35)).toEqual([207, 23, 23, 255]);
  expect(await pixel(bottom, 2, 2)).toEqual([233, 236, 239, 255]);
  expect((await bandCounts(bottom, 55, 80)).white).toBeGreaterThan(20);
  expect((await bandCounts(bottom, 55, 80)).dark).toBeGreaterThan(30);
  expect((await bandCounts(bottom, 0, 25)).white).toBe(0);
  await expect(page.locator('[data-wb-meta]')).toContainText('Text placed (bottom-center).');
  const defaultWhite = (await bandCounts(bottom, 55, 80)).white;

  // Outline off: same white glyphs, but the stroke pixels are gone — the band has no dark pixels.
  await runAtDefaults(page);
  await page.locator('[name="outline"]').uncheck();
  const plain = await addText(page, 'scene-text.png');
  expect((await bandCounts(plain, 55, 80)).white).toBeGreaterThan(20);
  expect((await bandCounts(plain, 55, 80)).dark).toBe(0);

  // Top-center: the glyphs move to the top band and leave the bottom band empty.
  await runAtDefaults(page);
  await page.locator('[name="position"]').selectOption('top-center');
  const top = await addText(page, 'scene-text.png');
  await expect(sharp(top).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });
  expect((await bandCounts(top, 0, 25)).white).toBeGreaterThan(20);
  expect((await bandCounts(top, 0, 25)).dark).toBeGreaterThan(30);
  expect((await bandCounts(top, 55, 80)).white).toBe(0);
  await expect(page.locator('[data-wb-meta]')).toContainText('Text placed (top-center).');

  // Size 30 on this 80 px tall picture: fontPx 24 (the clamp ceiling), so far more glyph pixels
  // land in the bottom band than at the default 12 px floor.
  await runAtDefaults(page);
  await page.locator('[name="size"]').fill('30');
  const big = await addText(page, 'scene-text.png');
  expect((await bandCounts(big, 55, 80)).white).toBeGreaterThan(defaultWhite);

  // A long line fits in the bottom band with both edges of the image untouched.
  await runAtDefaults(page, 'Harbour lights at dawn over the quiet bay');
  const long = await addText(page, 'scene-text.png');
  await expect(sharp(long).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });
  const { data, info } = await sharp(long).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const src = await sharp(await readFile(fixtureScene)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const inkColumns = new Set<number>();
  for (let y = 55; y < 80; y++) {
    for (let x = 0; x < info.width; x++) {
      const o = (y * info.width + x) * 4;
      if (data[o] !== src.data[o] || data[o + 1] !== src.data[o + 1] || data[o + 2] !== src.data[o + 2]) {
        inkColumns.add(x);
      }
    }
  }
  // Both ends are present inside the image and neither touches its border.
  expect(inkColumns.size).toBeGreaterThan(60);
  expect(Math.min(...inkColumns)).toBeGreaterThanOrEqual(3);
  expect(Math.max(...inkColumns)).toBeLessThan(info.width - 3);

  // Empty text is refused with the published message and produces no download.
  // Reload first: the workbench keeps the previous run's download visible after a refused rerun.
  await page.goto('/image-tools/add-text-to-image/');
  await page.locator('input[type=file]').setInputFiles(fixtureScene);
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText(/Enter text to place on the image\./);
  await expect(page.getByRole('link', { name: /Download .*\.png/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the landing stage:
  // the run button stays hidden until a file is chosen, so the processor's
  // "Choose an image first." guard is unreachable here (guide quotes it from code).

  // (The >40MP canvas refusal is code-verified in makeCanvas but not live-tested
  // here: decoding a >40MP picture in a headless browser is the slow path this
  // suite avoids. The guide states the cap from code.)

  // A non-image named .png is refused by the decoder, not annotated.
  await page.goto('/image-tools/add-text-to-image/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[name="text"]').fill('Harbour');
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText(/createImageBitmap|could not be decoded/i);
  await expect(page.getByRole('link', { name: /Download .*\.png/ })).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('add-text-to-image landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/add-text-to-image/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for add-text-to-image stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/add-text-to-image/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.at-diagram')).toHaveCount(0);
});
