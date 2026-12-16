import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published example: the 120 × 80 px scene.png fixture, before and after
// Brightness 10 / Contrast 10 / Saturation (%) 0 (probe-generated, see
// .scratch/photo-editor-probe/probe.mjs — same ImageMagick calls as the processor).
const exampleBefore = fileURLToPath(new URL('./fixtures/examples/photo-editor/scene.png', import.meta.url));
const exampleAfter = fileURLToPath(new URL('./fixtures/examples/photo-editor/scene-photo.png', import.meta.url));
const fixture = fileURLToPath(new URL('./fixtures/image-tools/scene.png', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function meanRGB(buffer: Buffer) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
  return sum / (info.width * info.height * 3);
}

async function edit(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Edit photo', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('photo-editor landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/photo-editor/');
});

test('photo-editor test fixture runs through the real controls: same dimensions, greyscale pixels, brighter mean', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const original = await readFile(fixture);
  await page.goto('/image-tools/photo-editor/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('spinbutton', { name: 'Brightness' }).fill('10');
  await page.getByRole('spinbutton', { name: 'Contrast' }).fill('10');
  await page.getByRole('spinbutton', { name: 'Saturation (%)' }).fill('0');

  const edited = await edit(page, 'scene-photo.png');
  await expect(sharp(edited).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });

  // Saturation 0: the red centre pixel loses its colour, channels equal.
  const centre = await pixel(edited, 50, 35);
  expect(centre[0]).toBe(centre[1]);
  expect(centre[0]).toBe(centre[2]);
  expect(centre[3]).toBe(255);
  expect(centre).not.toEqual(await pixel(original, 50, 35));
  expect(centre[0]).toBeGreaterThan(120);
  expect(centre[0]).toBeLessThan(160);

  // Brightness/contrast lift the whole picture and clip the palest pixel to white.
  expect(await pixel(edited, 10, 10)).toEqual([255, 255, 255, 255]);
  expect((await meanRGB(edited))).toBeGreaterThan((await meanRGB(original)) + 10);
  expect(Math.abs((await meanRGB(edited)) - (await meanRGB(await readFile(exampleAfter))))).toBeLessThan(1);

  // Preview of the finished image is shown after editing.
  await expect(page.getByRole('img', { name: 'Preview of the finished image' })).toBeVisible();

  // An image over the 4,096 px cap is refused with the published message.
  await page.goto('/image-tools/photo-editor/');
  const wide = await sharp({ create: { width: 4097, height: 4, channels: 3, background: 'white' } }).png().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.png', mimeType: 'image/png', buffer: wide });
  await page.getByRole('button', { name: 'Edit photo', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/exceeds the dimension or frame limits\. Try a smaller image or a shorter animation\./);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  expect(uploads).toEqual([]);
});

test('photo-editor landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/photo-editor/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for photo-editor stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/photo-editor/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pe-pair')).toBeHidden();
});
