import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: layers.psd is 48 × 24 px, 908 bytes (8BPS version 1, 4 channels, depth 8, RGB
// colour mode 3), byte-identical to tests/fixtures/image-tools/layers.psd. Its saved composite
// (the image readImages returns with frameCount 1) is opaque 220, 35, 35 on the left half and
// fully transparent (0, 0, 0, 0) on the right; the one editable layer, L1, holds the opposite
// halves and is discarded. Sharp cannot decode PSD, so the fixture is asserted by header bytes
// and the Node mirror probe (.scratch/psd-to-png-probe/probe.mjs).
//
// The probe mirrors the processor in src/tools/image/image-codecs.ts with the repo Magick WASM
// x86 build (readImages: frameCount 1, autoOrient, sRGB normalization, strip, depth 8; convert
// to PNG with no alpha removal or quality step): blank size → 48 × 24 px PNG, 118 bytes;
// Width 24 → 24 × 12 px PNG, 142 bytes, with edge columns (11,6) alpha 241 and (12,6) alpha 14.
// A sharp-encoded PNG of the same pixels is 146 bytes, so byte counts are encoder-specific; the
// live replay asserts the probe length, format, dimensions and exact pixels. Browser
// byte-equality with the Node probe is not asserted (same approach as avif-to-png-landing.spec.ts).
//
// Engine expectation: 'desktop-chromium' asserts strictly — exact pixels, dimensions, lengths
// and refusal wording, with no loosening for engine differences. Decoding here is the bundled
// Magick WASM worker (image-worker.ts), not a native browser PSD decoder or canvas, so native
// PSD support differences between Chromium and WebKit should not change the decoded pixels; the
// mobile-webkit project runs the same strict assertions against the same WASM path. If WebKit
// ever diverges, that is a defect to surface, not a reason to weaken the Chromium expectations.
const fixturePsd = fileURLToPath(new URL('./fixtures/examples/psd-to-png/layers.psd', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// BrowserWorkflow conversion tools carry [data-run], not [data-wb-run] (see avif-to-gif spec).
async function convert(page: Page, filename: string) {
  await page.locator('[data-wb-run], [data-run]').click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('psd-to-png landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/psd-to-png/');
});

test('psd-to-png test fixture runs through the real controls: composite preserved at full size and at fitted width, published refusals', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/psd-to-png/');
  await page.locator('input[type=file]').setInputFiles(fixturePsd);

  // Blank size: dimensions unchanged; opaque red and clear pixels exact, layer halves ignored.
  const full = await convert(page, 'layers.png');
  expect(full.length).toBe(118);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'png', width: 48, height: 24, hasAlpha: true });
  expect(await pixel(full, 8, 12)).toEqual([220, 35, 35, 255]);
  expect(await pixel(full, 23, 12)).toEqual([220, 35, 35, 255]);
  expect(await pixel(full, 24, 12)).toEqual([0, 0, 0, 0]);
  expect(await pixel(full, 40, 12)).toEqual([0, 0, 0, 0]);

  // Width only: fits proportionally to 24 × 12 px; mid-half pixels unchanged, edge columns blend.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('24');
  const fitted = await convert(page, 'layers.png');
  expect(fitted.length).toBe(142);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'png', width: 24, height: 12, hasAlpha: true });
  expect(await pixel(fitted, 4, 6)).toEqual([220, 35, 35, 255]);
  expect(await pixel(fitted, 11, 6)).toEqual([220, 35, 35, 241]);
  expect(await pixel(fitted, 12, 6)).toEqual([220, 35, 35, 14]);
  expect(await pixel(fitted, 23, 6)).toEqual([0, 0, 0, 0]);

  // The "settings" refusal (Width/Height not a whole number in 1–4,096) is documented in the
  // landing but not replayed live: the sibling conversion specs reach no verified control path
  // for it, so it is dropped here rather than guessed at.

  const fixture = await readFile(fixturePsd);
  const patched = (mutate: (view: DataView) => void) => {
    const copy = Buffer.from(fixture);
    mutate(new DataView(copy.buffer, copy.byteOffset, copy.byteLength));
    return copy;
  };

  // A 16-bit header (depth 16) fails the identifier gate and is refused with the re-save message.
  await page.goto('/image-tools/psd-to-png/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'layers.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: patched((view) => view.setUint16(22, 16)),
  });
  await page.locator('[data-wb-run], [data-run]').click();
  const depthError = page.getByRole('alert');
  await expect(depthError).toBeVisible({ timeout: 60000 });
  await expect(depthError).toHaveText(
    'This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // Non-PSD bytes named .psd take the same re-save message, not a conversion.
  await page.locator('input[type=file]').setInputFiles({
    name: 'notes.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: Buffer.from('not a psd at all'),
  });
  await page.locator('[data-wb-run], [data-run]').click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 60000 });
  await expect(invalidError).toHaveText(
    'This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // A header width over the 4,096 px cap is refused with the limits message, no download.
  await page.goto('/image-tools/psd-to-png/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'layers.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: patched((view) => view.setUint32(18, 4097)),
  });
  await page.locator('[data-wb-run], [data-run]').click();
  const wideError = page.getByRole('alert');
  await expect(wideError).toBeVisible({ timeout: 60000 });
  await expect(wideError).toHaveText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);
});

test('psd-to-png landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/psd-to-png/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for psd-to-png stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/psd-to-png/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pp-section')).toHaveCount(0);
});
