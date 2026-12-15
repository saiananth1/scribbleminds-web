import { expectPublicGuide } from './public-guide';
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

test('image-optimizer landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/image-optimizer/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/image-optimizer\/$/);
  await expect(page.getByRole('heading', { name: 'Image Optimizer', level: 1 })).toBeVisible();

  for (const id of ['quality-setting', 'worked-example', 'alpha-animation', 'limits-downloads']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  await expect(page.locator('.faq-item')).toHaveCount(0);

  // No trust phrases, and no download affordance in the guide or output stage yet.
  const stackText = (await page.locator('.tool-marketing-stack').textContent()) ?? '';
  for (const pattern of BANNED) {
    expect(stackText, String(pattern)).not.toMatch(pattern);
  }
  await expect(page.locator('.tool-marketing-stack').getByRole('link', { name: /Download/ })).toHaveCount(0);
  await expect(page.locator('[data-wb-output] a')).toHaveCount(0);

  // Fixture matches the probe record quoted in the landed worked example.
  const cases = JSON.parse(await readFile(casesPath, 'utf8')) as {
    fixture: { bytes: number; width: number; height: number; pixels: Record<string, number[]> };
    qualityCases: { input: number; toBlobArg: number }[];
    metaCases: { meta: string }[];
  };
  expect(cases.fixture).toMatchObject({ bytes: 4021, width: 64, height: 64 });
  expect(cases.fixture.pixels.opaqueGradient_8_12).toEqual([32, 48, 128, 255]);
  expect(cases.fixture.pixels.opaqueGradient_51_63).toEqual([204, 252, 128, 255]);
  expect(cases.fixture.pixels.transparent_60_8).toEqual([255, 0, 255, 0]);
  expect(cases.fixture.pixels.semiBlue_56_32).toEqual([0, 64, 255, 128]);
  expect(cases.qualityCases.find((c) => c.input === 101)?.toBlobArg).toBe(1);
  expect(cases.qualityCases.find((c) => c.input === 0)?.toBlobArg).toBe(0.01);
  expect(cases.metaCases[0]?.meta).toBe('Optimized 1 image(s) to WebP at 72% quality.');
  const fixtureBytes = await readFile(gradientPng);
  expect(fixtureBytes.length).toBe(cases.fixture.bytes);
  expect(isPng(fixtureBytes)).toBe(true);
  await expect(sharp(fixtureBytes).metadata()).resolves.toMatchObject({ format: 'png', width: 64, height: 64, hasAlpha: true });

  // Quality section, scoped (strict-mode safe): forced WebP, clamp, guidance.
  const quality = page.locator('section[aria-labelledby="quality-setting"]');
  await expect(quality).toContainText('starts at 72');
  await expect(quality).toContainText('rounded and clamped to 1–100');
  await expect(quality).toContainText('type 0 and it encodes as 1');
  await expect(quality).toContainText('encodes as 100');
  await expect(quality).toContainText('no lossless switch');
  await expect(quality).toContainText('adds another lossy generation');
  await expect(quality).toContainText('can come out larger than its source');
  await expect(quality.locator('a[href="/image-tools/png-to-webp/"]')).toBeVisible();
  await expect(quality.locator('a[href="/image-tools/image-convert/"]')).toBeVisible();

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const text of ['probe-gradient.png', '64 × 64', '4,021', '32, 48, 128', '255, 0, 255', 'probe-gradient.webp', 'Optimized 1 image(s) to WebP at 72% quality.', 'No before-and-after byte counts']) {
    await expect(worked).toContainText(text);
  }

  const alpha = page.locator('section[aria-labelledby="alpha-animation"]');
  await expect(alpha).toContainText('fully transparent');
  await expect(alpha).toContainText('half-transparent');
  await expect(alpha).toContainText('paints no background fill');
  await expect(alpha).toContainText('does not stay animated');
  await expect(alpha).toContainText('single still WebP');
  await expect(alpha).toContainText('not carried into the download');

  // Limits stay in a closed disclosure until opened.
  const limits = page.locator('section[aria-labelledby="limits-downloads"]');
  const details = limits.locator('details.io-technical');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(details.locator('summary')).toContainText('Technical details and limits');
  const limitsText = (await limits.textContent()) ?? '';
  expect(limitsText).toContain('40,000,000 pixels');
  expect(limitsText).toContain('archive.tar.webp');
  expect(limitsText).toContain('holiday.webp');
  expect(limitsText).toContain('file field is not multiple');
  await details.locator('summary').click();
  await expect(details).toContainText('Choose at least one image first.');
  await expect(details).toContainText('Image exceeds the 40-megapixel browser canvas limit.');
  await expect(details).toContainText('Could not encode image.');

  expect(uploads).toEqual([]);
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
