import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: hand-rolled 64x64 RGBA PNG from .scratch/image-optimizer-probe/probe.mjs
// (opaque gradient, fully transparent strip from x=52, one half-transparent blue
// pixel at (56,32)). The live processor (images-extras.ts:734-767, slug
// 'image-optimizer') forces WebP, rounds+clamps Quality (fallback 72) to 1-100
// then /100, draws the decoded bitmap 1:1 with no fill/resize and encodes with
// canvas.toBlob('image/webp'). Browser byte counts differ from any Node encoder,
// so replays assert filename, format magic, dimensions and alpha — never bytes.
const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/examples/image-optimizer/${name}`, import.meta.url));
const gradientPng = fixture('probe-gradient.png');
const casesPath = fixture('cases.json');

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

const isPng = (b: Buffer) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
const isWebp = (b: Buffer) =>
  b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP';

async function downloadNamed(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

async function runOptimizer(page: Page) {
  await page.locator('[data-wb-run], [data-run]').click();
}

async function uploadGradient(page: Page) {
  await page.goto('/image-tools/image-optimizer/');
  await page.locator('input[type=file]').setInputFiles(gradientPng);
}

// Chromium canvas writes real WebP for image/webp; WebKit may fall back to PNG
// bytes under the .webp name. Dimensions are asserted strictly either way.
function expectWebpDownload(buffer: Buffer, isWebkit: boolean) {
  if (isWebkit) {
    expect(isWebp(buffer) || isPng(buffer)).toBe(true);
  } else {
    expect(isWebp(buffer)).toBe(true);
  }
}

test('image-optimizer landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/image-optimizer/');
});

test('image-optimizer replays the probe fixture to a same-size WebP at the default quality', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const isWebkit = testInfo.project.name.includes('webkit');

  await uploadGradient(page);
  await expect(page.getByRole('spinbutton', { name: 'Quality' })).toHaveValue('72');
  await runOptimizer(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Optimized 1 image(s) to WebP at 72% quality.', { timeout: 60000 });
  const webp = await downloadNamed(page, 'probe-gradient.webp');
  expectWebpDownload(webp, isWebkit);
  const meta = await sharp(webp).metadata();
  if (!isWebkit) expect(meta.format).toBe('webp');
  expect(meta).toMatchObject({ width: 64, height: 64, hasAlpha: true });

  // Opaque gradient pixel survives lossy re-encode approximately.
  const [r, g, b, a] = await pixel(webp, 8, 12);
  expect(Math.abs(r - 32)).toBeLessThanOrEqual(20);
  expect(Math.abs(g - 48)).toBeLessThanOrEqual(20);
  expect(Math.abs(b - 128)).toBeLessThanOrEqual(20);
  expect(a).toBe(255);
  // Transparent strip and the half-transparent pixel keep their alpha.
  expect((await pixel(webp, 60, 8))[3]).toBe(0);
  expect(Math.abs((await pixel(webp, 56, 32))[3] - 128)).toBeLessThanOrEqual(16);
});

test('image-optimizer quality is rounded and clamped instead of refused', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const isWebkit = testInfo.project.name.includes('webkit');

  // Typed 101 clamps to 100 in the processor; meta reports the clamped percent.
  await uploadGradient(page);
  await page.getByRole('spinbutton', { name: 'Quality' }).fill('101');
  await runOptimizer(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Optimized 1 image(s) to WebP at 100% quality.', { timeout: 60000 });
  await expect(page.getByRole('alert')).toBeHidden();
  const at100 = await downloadNamed(page, 'probe-gradient.webp');
  expectWebpDownload(at100, isWebkit);
  await expect(sharp(at100).metadata()).resolves.toMatchObject({ width: 64, height: 64 });

  // Typed 0 clamps to 1 the same way.
  await uploadGradient(page);
  await page.getByRole('spinbutton', { name: 'Quality' }).fill('0');
  await runOptimizer(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Optimized 1 image(s) to WebP at 1% quality.', { timeout: 60000 });
  const at1 = await downloadNamed(page, 'probe-gradient.webp');
  expectWebpDownload(at1, isWebkit);
  await expect(sharp(at1).metadata()).resolves.toMatchObject({ width: 64, height: 64 });

  // Typed 72.6 rounds to 73 before encoding.
  await uploadGradient(page);
  await page.getByRole('spinbutton', { name: 'Quality' }).fill('72.6');
  await runOptimizer(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Optimized 1 image(s) to WebP at 73% quality.', { timeout: 60000 });
  const at73 = await downloadNamed(page, 'probe-gradient.webp');
  expectWebpDownload(at73, isWebkit);
  await expect(sharp(at73).metadata()).resolves.toMatchObject({ width: 64, height: 64 });
});

test('image-optimizer refuses an undecodable file with an alert and no download', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/image-optimizer/');
  await page.locator('input[type=file]').setInputFiles([
    { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') },
  ]);
  await runOptimizer(page);
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 60000 });
  expect(((await page.getByRole('alert').textContent()) ?? '').trim().length).toBeGreaterThan(0);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('image-optimizer landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/image-optimizer/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for image-optimizer stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/image-optimizer/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.io-section')).toHaveCount(0);
});
