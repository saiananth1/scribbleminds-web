import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: layers.psd is 48 × 24 px, 908 bytes (8BPS version 1, 4 channels,
// depth 8, RGB color mode). Its saved composite (the image readImages returns
// with frameCount 1) is opaque 220, 35, 35 on the left half and fully
// transparent on the right; the file's one editable layer, L1, holds the
// opposite halves and is discarded. The published layers.jpg beside the
// landing pair is the download this tool produces from it with the quality
// field blank (JPEG quality 92, transparency flattened onto white): 48 × 24 px,
// 320 bytes, pixel (8,12) = 219, 35, 35, 255 and (40,12) = 255, 255, 255, 255.
// Node probes with the repo's magick-wasm x86 (browser variant) build,
// replicating image-codecs.ts readImages (frameCount 1, sRGB normalise, strip,
// depth 8) + prepareOutput for jpg (white background, alpha removed,
// quality = typed ?? 92), gave byte-identical default output to the published
// file; typed quality 80 gave 333 bytes with edge pixel (24,12) =
// 255, 241, 246, 255, and width 24 at the default quality gave 24 × 12 px,
// 344 bytes. Header variants probed against identify(): depth 16, CMYK color
// mode and PSB version 2 all fail the gate (psdVariant message); a header
// width of 4097 throws under the worker limits at ping (dimensions message).
// The browser replays below assert the default byte-for-byte and the typed
// lengths/pixels exactly; refusals replay the probed header gates live.
const fixturePsd = fileURLToPath(new URL('./fixtures/image-tools/layers.psd', import.meta.url));
const publishedPsd = fileURLToPath(new URL('./fixtures/examples/psd-to-jpg/layers.psd', import.meta.url));
const publishedJpg = fileURLToPath(new URL('./fixtures/examples/psd-to-jpg/layers.jpg', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function convert(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert PSD to JPG', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('psd-to-jpg landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/psd-to-jpg/');
});

test('psd-to-jpg test fixture runs through the real controls: saved composite only, white flatten, typed quality and width fit', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/image-tools/psd-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(fixturePsd);

  // Quality blank (92): byte-for-byte the JPG published beside the composite pair.
  // The red is at the left (saved composite), not the right (layer L1 alone).
  const full = await convert(page, 'layers.jpg');
  expect(full.equals(await readFile(publishedJpg))).toBe(true);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 48, height: 24, hasAlpha: false });
  expect(await pixel(full, 8, 12)).toEqual([219, 35, 35, 255]);
  expect(await pixel(full, 24, 12)).toEqual([255, 255, 255, 255]);
  expect(await pixel(full, 40, 12)).toEqual([255, 255, 255, 255]);

  // Typed quality 80: different bytes at the published length, edge fringe probed in Node.
  await page.getByLabel(/JPG quality/i).fill('80');
  const q80 = await convert(page, 'layers.jpg');
  expect(q80.equals(full)).toBe(false);
  expect(q80.length).toBe(333);
  await expect(sharp(q80).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 48, height: 24, hasAlpha: false });
  expect(await pixel(q80, 24, 12)).toEqual([255, 241, 246, 255]);
  expect(await pixel(q80, 40, 12)).toEqual([255, 255, 255, 255]);

  // Width only (quality cleared back to the default 92): fits proportionally to 24 × 12 px.
  await page.getByLabel(/JPG quality/i).fill('');
  await page.getByLabel(/Width/).fill('24');
  const fitted = await convert(page, 'layers.jpg');
  expect(fitted.length).toBe(344);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 24, height: 12, hasAlpha: false });
  expect(await pixel(fitted, 4, 6)).toEqual([219, 35, 35, 255]);
  expect(await pixel(fitted, 23, 6)).toEqual([255, 255, 255, 255]);
});

test('psd-to-jpg refusals replay the header gates: 16-bit and non-PSD bytes take the re-save message, over-cap width takes the limits message', async ({ page }) => {
  test.setTimeout(240_000);
  const fixture = await readFile(fixturePsd);
  const patched = (mutate: (view: DataView) => void) => {
    const copy = Buffer.from(fixture);
    mutate(new DataView(copy.buffer, copy.byteOffset, copy.byteLength));
    return copy;
  };

  await page.goto('/image-tools/psd-to-jpg/');

  // 16-bit header (depth 16): identify() rejects it before decode, no download.
  await page.locator('input[type=file]').setInputFiles({
    name: 'layers.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: patched((view) => view.setUint16(22, 16)),
  });
  await page.getByRole('button', { name: 'Convert PSD to JPG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  // Non-PSD bytes named .psd: same targeted re-save message, not converted.
  await page.locator('input[type=file]').setInputFiles({
    name: 'notes.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: Buffer.from('not a psd at all'),
  });
  await page.getByRole('button', { name: 'Convert PSD to JPG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  // Header width 4097 (over the 4,096 px cap): refused at ping under the worker limits.
  await page.goto('/image-tools/psd-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'layers.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: patched((view) => view.setUint32(18, 4097)),
  });
  await page.getByRole('button', { name: 'Convert PSD to JPG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('psd-to-jpg landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/psd-to-jpg/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for psd-to-jpg stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/psd-to-jpg/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pj-pair')).toHaveCount(0);
});
