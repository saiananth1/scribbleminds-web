import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published example: a synthetic 240 × 120 px PNG (pale grey backdrop [233, 236, 239],
// shadow ellipse, darker patch, pale disc overlapping a red ring). The result beside it is
// the probe output of the tool's own flood-fill logic (.scratch/remove-image-background-probe/probe.mjs
// ports removeBackground() from src/tools/image/image-edits.ts:165-197 verbatim; the live tool
// runs that logic on ImageMagick-decoded pixels in a browser worker, so the replay below compares
// pixels and transparent counts, not PNG bytes).
const exampleSource = fileURLToPath(new URL('./fixtures/examples/remove-image-background/red-ring.png', import.meta.url));
const exampleResult = fileURLToPath(
  new URL('./fixtures/examples/remove-image-background/red-ring-background.png', import.meta.url),
);

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function transparentCount(buffer: Buffer) {
  const { data } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] === 0) count++;
  return count;
}

async function remove(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Remove image background', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('remove-image-background landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/remove-image-background/');
});

test('remove-image-background test fixture runs through the real controls: defaults match the published pixels, tolerance 0 clears less, published limits refuse', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const published = await readFile(exampleResult);
  await page.goto('/image-tools/remove-image-background/');
  await page.locator('input[type=file]').setInputFiles(exampleSource);

  // Defaults (Top left corner, tolerance 15): same transparent count and key pixels as the published result.
  const removed = await remove(page, 'red-ring-background.png');
  await expect(sharp(removed).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 120, hasAlpha: true });
  expect(await transparentCount(removed)).toBe(23_378);
  expect(await transparentCount(removed)).toBe(await transparentCount(published));
  expect((await pixel(removed, 4, 4))[3]).toBe(0);
  expect((await pixel(removed, 60, 94))[3]).toBe(0); // shadow cleared
  expect((await pixel(removed, 88, 54))[3]).toBe(0); // pale disc over the ring cleared
  expect(await pixel(removed, 30, 96)).toEqual([180, 186, 192, 255]); // darker patch kept
  expect(await pixel(removed, 120, 54)).toEqual([233, 236, 239, 255]); // enclosed interior kept opaque
  expect(await pixel(removed, 120, 25)).toEqual([207, 23, 23, 255]); // ring kept
  await expect(page.getByRole('img', { name: 'Preview of the finished image' })).toBeVisible();

  // Tolerance 0: only exact corner-colour pixels clear, so the shadow and pale disc survive.
  await page.goto('/image-tools/remove-image-background/');
  await page.locator('input[type=file]').setInputFiles(exampleSource);
  await page.getByLabel('Color tolerance (%)', { exact: true }).fill('0');
  const exactOnly = await remove(page, 'red-ring-background.png');
  expect(await transparentCount(exactOnly)).toBe(20_600);
  expect(await pixel(exactOnly, 60, 94)).toEqual([200, 206, 212, 255]); // shadow kept at 0%
  expect((await pixel(exactOnly, 88, 54))[3]).toBe(255); // pale disc kept at 0%
  expect((await pixel(exactOnly, 4, 4))[3]).toBe(0); // exact backdrop still clears

  // Over the 4-megapixel background cap (2001 × 2000 = 4,002,000 px): refused with the published message,
  // even though the general 12.5-megapixel / 4,096 px limits pass.
  await page.goto('/image-tools/remove-image-background/');
  const huge = await sharp({ create: { width: 2001, height: 2000, channels: 3, background: '#E9ECEF' } }).png().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'too-many-pixels.png', mimeType: 'image/png', buffer: huge });
  await page.getByRole('button', { name: 'Remove image background', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/This tool supports images up to 4 megapixels\. Resize the image first\./);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  // A non-image named .png is refused as unreadable, not filled.
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await page.getByRole('button', { name: 'Remove image background', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  expect(uploads).toEqual([]);
});

test('remove-image-background landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/remove-image-background/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for remove-image-background stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/remove-image-background/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.rb-pair')).toHaveCount(0);
});
