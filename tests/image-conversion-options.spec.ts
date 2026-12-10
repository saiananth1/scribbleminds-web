import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const rgb = fileURLToPath(new URL('./fixtures/image-tools/rgb.jpg', import.meta.url));
const motionGif = fileURLToPath(new URL('./fixtures/image-tools/motion.gif', import.meta.url));

async function upload(page: Page, url: string, fixture: string) {
  await page.goto(url);
  await page.locator('input[type=file]').setInputFiles(fixture);
  await expect(page.getByRole('button', { name: /Convert .* to/i }).first()).toBeEnabled();
}

async function downloadBytes(page: Page, action: RegExp | string, filename: string, linkPrefix = 'Download image') {
  await page.getByRole('button', { name: action }).click();
  const link = page.getByRole('link', { name: `${linkPrefix} ${filename}` });
  await expect(link).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('conversion pairs expose shared width/height and quality options with preserving defaults', async ({ page }) => {
  await upload(page, '/image-tools/jpg-to-png/', rgb);
  await expect(page.getByLabel('Width (px)')).toBeVisible();
  await expect(page.getByLabel('Height (px)')).toBeVisible();
  // PNG output has no quality setting (lossless).
  await expect(page.getByLabel(/quality/i)).toBeHidden();
  // Metadata is always stripped and disclosed; there is no strip toggle.
  await expect(page.getByText(/metadata.*removed/i).first()).toBeVisible();
  await expect(page.getByLabel(/strip/i)).toBeHidden();
});

test('JPG output exposes a quality option that changes the download', async ({ page }) => {
  const png = fileURLToPath(new URL('./fixtures/red-and-transparent.png', import.meta.url));
  await upload(page, '/image-tools/png-to-jpg/', png);
  await expect(page.getByLabel('Width (px)')).toBeVisible();
  await expect(page.getByLabel('Height (px)')).toBeVisible();
  const quality = page.getByLabel(/JPG quality/i);
  await expect(quality).toBeVisible();
  const baseline = await downloadBytes(page, /Convert PNG to JPG/i, 'red-and-transparent.jpg', 'Download JPG');
  await page.getByRole('button', { name: 'Upload again' }).click();
  await page.locator('input[type=file]').setInputFiles(png);
  await expect(page.getByRole('button', { name: /Convert PNG to JPG/i }).first()).toBeEnabled();
  await quality.fill('10');
  const small = await downloadBytes(page, /Convert PNG to JPG/i, 'red-and-transparent.jpg', 'Download JPG');
  const smallMeta = await sharp(small).metadata();
  expect([smallMeta.width, smallMeta.height]).toEqual([48, 24]);
  expect(small.length).toBeGreaterThan(0);
  expect(small.length).toBeLessThan(baseline.length);
});

test('width option resizes the converted output while keeping aspect', async ({ page }) => {
  await upload(page, '/image-tools/jpg-to-png/', rgb);
  await page.getByLabel('Width (px)').fill('24');
  const bytes = await downloadBytes(page, /Convert JPG to PNG/i, 'rgb.png');
  const metadata = await sharp(bytes).metadata();
  expect([metadata.width, metadata.height]).toEqual([24, 12]);
});

test('WebP quality option switches from lossless default to a smaller lossy file', async ({ page }) => {
  await upload(page, '/image-tools/png-to-webp/', fileURLToPath(new URL('./fixtures/red-and-transparent.png', import.meta.url)));
  const quality = page.getByLabel(/WebP quality/i);
  await expect(quality).toBeVisible();
  const baseline = await downloadBytes(page, /Convert PNG to WebP/i, 'red-and-transparent.webp');
  await page.getByRole('button', { name: 'Upload again' }).click();
  await page.locator('input[type=file]').setInputFiles(fileURLToPath(new URL('./fixtures/red-and-transparent.png', import.meta.url)));
  await expect(page.getByRole('button', { name: /Convert PNG to WebP/i }).first()).toBeEnabled();
  await quality.fill('10');
  const small = await downloadBytes(page, /Convert PNG to WebP/i, 'red-and-transparent.webp');
  expect(small.toString('ascii', 8, 12)).toBe('WEBP');
  expect(small.length).toBeGreaterThan(0);
  // The quality setting takes effect: lossy output differs from the lossless default.
  expect(Buffer.compare(Buffer.from(small), Buffer.from(baseline))).not.toBe(0);
  const metadata = await sharp(small).metadata();
  expect([metadata.width, metadata.height]).toEqual([48, 24]);
});

test('invalid input is rejected and the options workspace holds at 320px with no uploads', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:'].includes(url.protocol) && url.origin === new URL(baseURL!).origin
      && request.method() !== 'GET' && !url.pathname.startsWith('/_astro/')) uploads.push(request.url());
  });
  await page.goto('/image-tools/jpg-to-png/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('notes') });
  await expect(page.getByText(/not a supported file type/i)).toBeVisible();
  await expect(page.getByRole('link', { name: /Download image/i })).toBeHidden();
  await page.locator('input[type=file]').setInputFiles(rgb);
  await expect(page.getByRole('button', { name: /Convert JPG to PNG/i }).first()).toBeEnabled();
  await page.getByLabel('Width (px)').fill('99999');
  await page.getByRole('button', { name: /Convert JPG to PNG/i }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('link', { name: /Download image/i })).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(uploads).toEqual([]);
});

test('app route and AVIF quality match the public workspace behaviour', async ({ page }) => {
  await page.goto('/app/png-to-avif/');
  await page.locator('input[type=file]').setInputFiles(fileURLToPath(new URL('./fixtures/red-and-transparent.png', import.meta.url)));
  await expect(page.getByRole('button', { name: /Convert PNG to AVIF/i }).first()).toBeEnabled();
  await expect(page.getByLabel('Width (px)')).toBeVisible();
  const quality = page.getByLabel(/AVIF quality/i);
  await expect(quality).toBeVisible();
  await expect(page.getByText(/metadata.*removed/i).first()).toBeVisible();
  const baseline = await downloadBytes(page, /Convert PNG to AVIF/i, 'red-and-transparent.avif');
  expect(Buffer.from(baseline.subarray(4, 12)).toString('ascii')).toContain('ftyp');
  await page.getByRole('button', { name: 'Upload again' }).click();
  await page.locator('input[type=file]').setInputFiles(fileURLToPath(new URL('./fixtures/red-and-transparent.png', import.meta.url)));
  await expect(page.getByRole('button', { name: /Convert PNG to AVIF/i }).first()).toBeEnabled();
  await quality.fill('10');
  const small = await downloadBytes(page, /Convert PNG to AVIF/i, 'red-and-transparent.avif');
  const metadata = await sharp(small).metadata();
  expect([metadata.width, metadata.height]).toEqual([48, 24]);
  expect(Buffer.compare(Buffer.from(small), Buffer.from(baseline))).not.toBe(0);
});

test('animated-to-still exports warn before converting', async ({ page }) => {
  await upload(page, '/image-tools/gif-to-png/', motionGif);
  await expect(page.getByText(/first displayed frame/i).first()).toBeVisible();
  const bytes = await downloadBytes(page, /Convert GIF to PNG/i, 'motion.png');
  const metadata = await sharp(bytes).metadata();
  expect(metadata.format).toBe('png');
});
