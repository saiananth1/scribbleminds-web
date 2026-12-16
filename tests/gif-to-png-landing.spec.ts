import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published example: a generated 240 × 120 px, 3-frame GIF (red/green/blue rings, 500 ms apart).
// The stills in the landing strip are its displayed frames; three-frame.png beside the strip is
// the file this tool downloaded from it (asserted byte-for-byte below).
const exampleGif = fileURLToPath(new URL('./fixtures/examples/gif-to-png/three-frame.gif', import.meta.url));
const examplePng = fileURLToPath(new URL('./fixtures/examples/gif-to-png/three-frame.png', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function convert(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert GIF to PNG', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('gif-to-png landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/gif-to-png/');
});

test('gif-to-png test fixture runs through the real controls: first frame only, proportional width fit, published limits', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/gif-to-png/');
  await page.locator('input[type=file]').setInputFiles(exampleGif);

  // Full size: byte-for-byte the PNG published beside the strip in the landing.
  const full = await convert(page, 'three-frame.png');
  expect(full.equals(await readFile(examplePng))).toBe(true);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 120 });
  expect((await pixel(full, 120, 40))[3]).toBe(0);

  // Width only: fits proportionally to 120 × 60 px.
  await page.getByLabel(/Width/).fill('120');
  const fitted = await convert(page, 'three-frame.png');
  expect(fitted.length).toBe(1387);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 60 });
  expect(await pixel(fitted, 0, 0)).toEqual([0, 0, 0, 0]);

  // A GIF over the 4,096 px canvas cap is refused with the published message.
  await page.goto('/image-tools/gif-to-png/');
  const wide = await sharp({ create: { width: 4097, height: 4, channels: 3, background: 'white' } }).gif().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.gif', mimeType: 'image/gif', buffer: wide });
  await page.getByRole('button', { name: 'Convert GIF to PNG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/exceeds the dimension or frame limits\. Try a smaller image or a shorter animation\./);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  // A non-GIF named .gif is refused as unreadable, not converted.
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.gif', mimeType: 'image/gif', buffer: Buffer.from('not a gif') });
  await page.getByRole('button', { name: 'Convert GIF to PNG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('gif-to-png landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/gif-to-png/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for gif-to-png stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/gif-to-png/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gt-strip')).toHaveCount(0);
});
