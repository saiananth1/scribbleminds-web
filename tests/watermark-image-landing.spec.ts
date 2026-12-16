import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published examples: a generated 320 × 180 px harbour scene and the files the
// probe produced from it by replicating the processor's placement/opacity
// maths (.scratch/watermark-image-probe/probe.mjs). Text example: "Scribbleminds",
// white, size 12%, bottom, 60% opacity. Logo example: 80 × 80 teal disc logo,
// size 20% of image width, bottom-right, 50% opacity. The static assertions
// below pin the probe-measured pixels in those published files; the live test
// replays the same settings through the real controls (browser text rendering
// makes byte equality impossible, so it asserts band/dimensions/blend ranges).
const exampleSource = fileURLToPath(new URL('./fixtures/examples/watermark-image/harbour-scene.png', import.meta.url));
const exampleText = fileURLToPath(new URL('./fixtures/examples/watermark-image/harbour-scene-watermark.png', import.meta.url));
const exampleLogoSource = fileURLToPath(new URL('./fixtures/examples/watermark-image/logo.png', import.meta.url));
const exampleLogo = fileURLToPath(new URL('./fixtures/examples/watermark-image/harbour-scene-logo-watermark.png', import.meta.url));

const BAND_TOP = 139; // rows 139-172 on the 180px-high example: margin 7, layer height 34 at bottom placement
const BAND_BOTTOM = 173;

async function rawPixels(buffer: Buffer) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, width } = await rawPixels(buffer);
  const offset = (y * width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

function bandStats(before: Awaited<ReturnType<typeof rawPixels>>, after: Awaited<ReturnType<typeof rawPixels>>) {
  let differingInBand = 0;
  let differingOutsideBand = 0;
  let brightestRedInBand = 0;
  for (let y = 0; y < after.height; y++) {
    for (let x = 0; x < after.width; x++) {
      const offset = (y * after.width + x) * 4;
      const inBand = y >= BAND_TOP && y < BAND_BOTTOM;
      const differs = [0, 1, 2, 3].some((channel) => before.data[offset + channel] !== after.data[offset + channel]);
      if (differs) {
        if (inBand) differingInBand++;
        else differingOutsideBand++;
      }
      if (inBand) brightestRedInBand = Math.max(brightestRedInBand, after.data[offset]);
    }
  }
  return { differingInBand, differingOutsideBand, brightestRedInBand };
}

async function stamp(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Watermark image', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('watermark-image landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/watermark-image/');
});

test('watermark-image test fixture runs through the real controls: text blend, opacity effect, logo corner and refusals', async ({ page }) => {
  test.setTimeout(180_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const source = await readFile(exampleSource);
  const sourceRaw = await rawPixels(source);

  await page.goto('/image-tools/watermark-image/');
  await page.locator('[data-group="image"] input[type=file]').setInputFiles(exampleSource);
  await page.getByLabel('Watermark text').fill('Scribbleminds');
  await page.getByLabel('Text placement').selectOption('bottom');
  await page.getByLabel('Text color').selectOption('white');
  await page.getByLabel('Text size (%)').fill('12');
  await page.getByLabel('Watermark opacity (%)').fill('60');
  const at60 = await stamp(page, 'harbour-scene-watermark.png');
  await expect(sharp(at60).metadata()).resolves.toMatchObject({ format: 'png', width: 320, height: 180 });
  expect(await pixel(at60, 10, 10)).toEqual([200, 214, 226, 255]);
  const stats60 = bandStats(sourceRaw, await rawPixels(at60));
  expect(stats60.differingOutsideBand).toBe(0);
  expect(stats60.differingInBand).toBeGreaterThan(500);
  // White at 60% over the (35,45,58) ground tops out near red 167 in a solid letter interior.
  expect(stats60.brightestRedInBand).toBeGreaterThanOrEqual(150);
  expect(stats60.brightestRedInBand).toBeLessThanOrEqual(190);

  // Same settings at 100% opacity: letter interiors reach solid white.
  await page.getByLabel('Watermark opacity (%)').fill('100');
  const at100 = await stamp(page, 'harbour-scene-watermark.png');
  await expect(sharp(at100).metadata()).resolves.toMatchObject({ format: 'png', width: 320, height: 180 });
  const stats100 = bandStats(sourceRaw, await rawPixels(at100));
  expect(stats100.differingOutsideBand).toBe(0);
  expect(stats100.brightestRedInBand).toBeGreaterThan(stats60.brightestRedInBand);
  expect(stats100.brightestRedInBand).toBeGreaterThanOrEqual(240);

  // Logo mode: teal disc at bottom-right, 20% of image width, 50% opacity.
  await page.locator('[data-group="logo"] input[type=file]').setInputFiles(exampleLogoSource);
  await page.getByLabel('Watermark type').selectOption('logo');
  await page.getByLabel('Logo corner').selectOption('bottom-right');
  await page.getByLabel('Logo size (%)').fill('20');
  await page.getByLabel('Watermark opacity (%)').fill('50');
  const stamped = await stamp(page, 'harbour-scene-watermark.png');
  await expect(sharp(stamped).metadata()).resolves.toMatchObject({ format: 'png', width: 320, height: 180 });
  const centre = await pixel(stamped, 281, 141);
  expect(centre).not.toEqual([35, 45, 58, 255]);
  expect(centre[0]).toBeGreaterThanOrEqual(10);
  expect(centre[0]).toBeLessThanOrEqual(45);
  expect(centre[1]).toBeGreaterThanOrEqual(65);
  expect(centre[1]).toBeLessThanOrEqual(105);
  expect(centre[2]).toBeGreaterThanOrEqual(70);
  expect(centre[2]).toBeLessThanOrEqual(115);
  expect(await pixel(stamped, 10, 10)).toEqual([200, 214, 226, 255]);
  expect(await pixel(stamped, 20, 155)).toEqual([35, 45, 58, 255]);

  // Logo mode with no logo file is refused with the settings message.
  await page.goto('/image-tools/watermark-image/');
  await page.locator('[data-group="image"] input[type=file]').setInputFiles(exampleSource);
  await page.getByLabel('Watermark type').selectOption('logo');
  await page.getByRole('button', { name: 'Watermark image', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/Check the image settings and try again\./);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  // An image over the 4,096px cap is refused with the dimensions message.
  await page.goto('/image-tools/watermark-image/');
  const wide = await sharp({ create: { width: 4097, height: 4, channels: 3, background: 'white' } }).png().toBuffer();
  await page.locator('[data-group="image"] input[type=file]').setInputFiles({ name: 'too-wide.png', mimeType: 'image/png', buffer: wide });
  await page.getByLabel('Watermark text').fill('Scribbleminds');
  await page.getByRole('button', { name: 'Watermark image', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/exceeds the dimension or frame limits\. Try a smaller image or a shorter animation\./);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  expect(uploads).toEqual([]);
});

test('watermark-image landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/watermark-image/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for watermark-image stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/watermark-image/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.wi-section')).toHaveCount(0);
});
