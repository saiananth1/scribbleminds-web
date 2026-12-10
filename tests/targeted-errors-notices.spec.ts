import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const fixtures = (name: string) => fileURLToPath(new URL(`./fixtures/image-tools/${name}`, import.meta.url));

async function downloadImage(page: Page, action: string, filename: string) {
  await page.getByRole('button', { name: action, exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

/** Minimal 8BPS header: version 1, 48x24, selectable depth and color mode. */
function psdHeader({ depth = 8, mode = 3 }: { depth?: number; mode?: number }) {
  const bytes = Buffer.alloc(26);
  bytes.write('8BPS', 0);
  bytes.writeUInt16BE(1, 4);
  bytes.writeUInt16BE(4, 12);
  bytes.writeUInt32BE(24, 14);
  bytes.writeUInt32BE(48, 18);
  bytes.writeUInt16BE(depth, 22);
  bytes.writeUInt16BE(mode, 24);
  return bytes;
}

/** Minimal Targa header: 48x24, selectable image type and bit depth. */
function tgaHeader({ type = 2, bits = 24, size = 64 }: { type?: number; bits?: number; size?: number }) {
  const bytes = Buffer.alloc(size);
  bytes[1] = 0;
  bytes[2] = type;
  bytes.writeUInt16LE(48, 12);
  bytes.writeUInt16LE(24, 14);
  bytes[16] = bits;
  return bytes;
}

test('a CMYK PSD names the recovery instead of a generic error', async ({ page }) => {
  await page.goto('/image-tools/psd-to-png/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'cmyk.psd', mimeType: 'image/vnd.adobe.photoshop', buffer: psdHeader({ mode: 4 }),
  });
  await page.getByRole('button', { name: 'Convert PSD to PNG' }).click();
  await expect(page.getByRole('alert')).toHaveText(/Maximize Compatibility/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('a non-PSD renamed to .psd gets the PSD recovery message', async ({ page }) => {
  await page.goto('/image-tools/psd-to-png/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'wrong.psd', mimeType: 'image/vnd.adobe.photoshop', buffer: await readFile(fixtures('rgba.tiff')),
  });
  await page.getByRole('button', { name: 'Convert PSD to PNG' }).click();
  await expect(page.getByRole('alert')).toHaveText(/Maximize Compatibility/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('a 16-bit PSD shows the targeted error on the app route', async ({ page }) => {
  await page.goto('/app/psd-to-png/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sixteen.psd', mimeType: 'image/vnd.adobe.photoshop', buffer: psdHeader({ depth: 16 }),
  });
  await page.getByRole('button', { name: 'Convert PSD to PNG' }).click();
  await expect(page.getByRole('alert')).toHaveText(/8-bit RGB/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('a run-length-encoded TGA names the re-save recovery', async ({ page }) => {
  await page.goto('/image-tools/tga-to-png/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'rle.tga', mimeType: 'image/x-tga', buffer: tgaHeader({ type: 10 }),
  });
  await page.getByRole('button', { name: 'Convert TGA to PNG' }).click();
  await expect(page.getByRole('alert')).toHaveText(/uncompressed 24-bit or 32-bit TGA/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('a 16-bit TGA shows the same targeted recovery message', async ({ page }) => {
  await page.goto('/image-tools/tga-to-png/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sixteen.tga', mimeType: 'image/x-tga', buffer: tgaHeader({ type: 2, bits: 16, size: 2322 }),
  });
  await page.getByRole('button', { name: 'Convert TGA to PNG' }).click();
  await expect(page.getByRole('alert')).toHaveText(/uncompressed 24-bit or 32-bit TGA/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('a mislabeled TGA keeps the generic unreadable message', async ({ page }) => {
  await page.goto('/image-tools/tga-to-png/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'wrong.tga', mimeType: 'image/x-tga', buffer: await readFile(fixtures('rgba.tiff')),
  });
  await page.getByRole('button', { name: 'Convert TGA to PNG' }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('grayscale and 16-bit TIFF files name the 8-bit RGB requirement', async ({ page }) => {
  for (const name of ['gray.tiff', 'sixteen-bit.tiff']) {
    await page.goto('/image-tools/tiff-to-png/');
    await page.locator('input[type=file]').setInputFiles(fixtures(name));
    await page.getByRole('button', { name: 'Convert TIFF to PNG' }).click();
    await expect(page.getByRole('alert')).toHaveText(/Only 8-bit RGB or RGBA TIFF/);
    await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
  }
});

test('a multi-page TIFF states the detected page count on the result', async ({ page }) => {
  await page.goto('/image-tools/tiff-to-png/');
  await page.locator('input[type=file]').setInputFiles(fixtures('two-pages.tiff'));
  await downloadImage(page, 'Convert TIFF to PNG', 'two-pages.png');
  await expect(page.getByText('Exported page 1 of 2 — extra pages were omitted.')).toBeVisible();

  await page.goto('/image-tools/tiff-to-png/');
  await page.locator('input[type=file]').setInputFiles(fixtures('rgba.tiff'));
  await downloadImage(page, 'Convert TIFF to PNG', 'rgba.png');
  await expect(page.getByText(/Exported page 1 of/)).toBeHidden();
});

test('an SVG with remote assets shows a dismissible omission notice', async ({ page }) => {
  await page.goto('/image-tools/svg-to-png/');
  await page.locator('input[type=file]').setInputFiles(fixtures('local.svg'));
  await downloadImage(page, 'Convert SVG to PNG', 'local.png');
  const notice = page.getByText('Some linked images, fonts, or styles were omitted.');
  await expect(notice).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss' }).click();
  await expect(notice).toBeHidden();
  await expect(page.getByRole('link', { name: 'Download image local.png' })).toBeVisible();

  await page.goto('/image-tools/svg-to-png/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'plain.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="24"><rect width="48" height="24" fill="red"/></svg>'),
  });
  await downloadImage(page, 'Convert SVG to PNG', 'plain.png');
  await expect(page.getByText('Some linked images, fonts, or styles were omitted.')).toBeHidden();
});

test('a HEIC upload shows a neutral file card instead of a broken preview', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('/image-tools/heic-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(fixtures('still.heic'));
  await expect(page.getByText('Preview not available for this format')).toBeVisible();
  await expect(page.locator('[data-generic-preview] img')).toBeHidden();
  await downloadImage(page, 'Convert HEIC to JPG', 'still.jpg');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
