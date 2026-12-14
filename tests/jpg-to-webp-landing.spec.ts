import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures: rgb.jpg is 48 × 24 px, 721 bytes (no alpha, no ICC, no EXIF);
// oriented.jpg is stored 48 × 24 px, 1,363 bytes, EXIF orientation 6 with an
// ICC profile. The published pair beside the landing is a generated
// photographic-style JPG (seeded pixels via a sharp raw buffer, JPG quality
// 90): photo.jpg is 640 × 400 px, 64,758 bytes. Its published WebP is this
// tool's blank-quality (lossless) output from the repo-exact Node probe
// (@imagemagick/magick-wasm x86, the browser variant; image-codecs.ts sets
// the lossless flag only when quality is blank): 640 × 400 px, 202,948
// bytes, hasAlpha false, decoded pixels identical to the decoded JPG.
// Probe also measured typed quality 92 = 71,886 bytes, quality 80 = 33,472
// bytes (published as photo-q80.webp) and quality 100 = 111,538 bytes on
// the same photo, and 98 / 124 / 134 bytes lossless / 92 / 100 on rgb.jpg.
// Browser replays below assert format and dimensions only: no browser byte
// count is asserted, because browser-vs-probe byte equality was not proven
// for this page (the on-disk published files above are the probe outputs).
const rgbJpg = fileURLToPath(new URL('./fixtures/image-tools/rgb.jpg', import.meta.url)); // 48 × 24, 721 bytes
const orientedJpg = fileURLToPath(new URL('./fixtures/image-tools/oriented.jpg', import.meta.url)); // stored 48 × 24, orientation 6
const publishedJpg = fileURLToPath(new URL('../public/examples/jpg-to-webp/photo.jpg', import.meta.url));
const publishedWebp = fileURLToPath(new URL('../public/examples/jpg-to-webp/photo.webp', import.meta.url));
const publishedWebp80 = fileURLToPath(new URL('../public/examples/jpg-to-webp/photo-q80.webp', import.meta.url));

async function convert(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert JPG to WebP', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('jpg-to-webp landing shows the lossless-default example, steps, requirements, WebP-vs-JPG decision and failures, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/jpg-to-webp/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/jpg-to-webp\/$/);
  await expect(page.getByRole('heading', { name: 'Convert JPG to WebP', level: 1 })).toBeVisible();

  // Section shell: jump nav, focusable headings, back-to-tool return.
  for (const [id, label] of [
    ['blank-is-lossless', 'Blank means lossless'],
    ['convert-steps', 'Steps'],
    ['file-requirements', 'File requirements'],
    ['webp-or-jpg', 'WebP or JPG?'],
    ['if-it-fails', 'If it fails'],
  ] as const) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
    await expect(page.getByRole('link', { name: label, exact: true }).first()).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Published pair: the generated JPG beside its lossless-default WebP from the probe.
  const result = page.getByRole('img', { name: /produced from photo\.jpg/ });
  await expect(result).toHaveAttribute('src', '/examples/jpg-to-webp/photo.webp');
  await result.scrollIntoViewIfNeeded();
  await expect.poll(() => result.evaluate((img: HTMLImageElement) => img.naturalWidth), { timeout: 15_000 }).toBe(640);
  await expect(page.getByRole('link', { name: 'Download the example JPG (64,758 bytes)' })).toHaveAttribute('href', '/examples/jpg-to-webp/photo.jpg');
  await expect(page.getByRole('link', { name: 'Download its lossless WebP from this tool (202,948 bytes)' })).toHaveAttribute('href', '/examples/jpg-to-webp/photo.webp');
  await expect(page.locator('section[aria-labelledby="blank-is-lossless"]')).toContainText('640 × 400 px · 64,758 bytes');
  await expect(page.locator('section[aria-labelledby="blank-is-lossless"]')).toContainText('including 100');

  // The published files really are the probe pair: sizes, formats, no alpha,
  // no metadata carried over, and identical decoded pixels at the default.
  const jpgBytes = await readFile(publishedJpg);
  const webpBytes = await readFile(publishedWebp);
  const webp80Bytes = await readFile(publishedWebp80);
  expect(jpgBytes.length).toBe(64_758);
  expect(webpBytes.length).toBe(202_948);
  expect(webp80Bytes.length).toBe(33_472);
  expect(webpBytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(webpBytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
  await expect(sharp(jpgBytes).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 640, height: 400, hasAlpha: false });
  const webpMeta = await sharp(webpBytes).metadata();
  expect(webpMeta).toMatchObject({ format: 'webp', width: 640, height: 400, hasAlpha: false });
  expect(webpMeta.exif).toBeFalsy();
  expect(webpMeta.icc).toBeFalsy();
  await expect(sharp(webp80Bytes).metadata()).resolves.toMatchObject({ format: 'webp', width: 640, height: 400, hasAlpha: false });
  const jpgRaw = await sharp(jpgBytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const webpRaw = await sharp(webpBytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(webpRaw.data.equals(jpgRaw.data)).toBe(true);

  // Steps quote the real controls; requirements carry the verified caps and rules.
  const steps = page.locator('.jw-steps');
  await expect(steps).toContainText('Choose JPG');
  await expect(steps).toContainText('WebP quality');
  await expect(steps).toContainText('320 × 200 px');
  await expect(steps).toContainText('Convert JPG to WebP');
  const requirements = page.locator('.jw-rows').first();
  await expect(requirements).toContainText('16 MB');
  await expect(requirements).toContainText('4,096 px');
  await expect(requirements).toContainText('12.5 megapixels');
  await expect(requirements).toContainText('No transparency added');
  await expect(requirements).toContainText('24 × 48 px');

  // WebP-vs-JPG decision carries the measured photo numbers and the sibling links.
  const decision = page.locator('section[aria-labelledby="webp-or-jpg"]');
  await expect(decision).toContainText('64,758');
  await expect(decision).toContainText('202,948');
  await expect(decision).toContainText('71,886');
  await expect(decision).toContainText('33,472');
  await expect(decision).toContainText('111,538');
  await expect(decision).toContainText('640 × 400 px');
  await expect(page.locator('a[href="/image-tools/jpg-to-png/"]').first()).toBeVisible();
  await expect(page.locator('a[href="/image-tools/webp-to-jpg/"]').first()).toBeVisible();

  // Failure guidance quotes the real refusal wording for this tool.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('This file could not be read as a supported image. Choose a valid file in one of the listed formats.');
  await expect(failures).toContainText('This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.');
  await expect(failures).toContainText('Check the image settings and try again.');

  // Visible FAQs and structured data align 1:1 (6 generated questions for this pair).
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity).toHaveLength(6);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('jpg-to-webp worked examples replay through the real controls: fixture dims/format, typed quality differs, width fits proportionally', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/image-tools/jpg-to-webp/');
  await page.locator('input[type=file]').setInputFiles(rgbJpg);

  // Quality blank (lossless default): WebP at the fixture size, still opaque.
  const full = await convert(page, 'rgb.webp');
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 24, hasAlpha: false });
  expect(full.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(full.subarray(8, 12).toString('ascii')).toBe('WEBP');

  // Typed quality is a lossy encode: different bytes from the blank default.
  await page.getByLabel(/WebP quality/i).fill('92');
  const lossy92 = await convert(page, 'rgb.webp');
  expect(lossy92.equals(full)).toBe(false);
  await expect(sharp(lossy92).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 24, hasAlpha: false });

  // Width only (quality cleared back to the lossless default): fits to 24 × 12 px.
  await page.getByLabel(/WebP quality/i).fill('');
  await page.getByLabel(/Width/).fill('24');
  const fitted = await convert(page, 'rgb.webp');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'webp', width: 24, height: 12 });

  // Example photo: blank quality keeps 640 × 400 px and strips metadata;
  // Width 320 fits proportionally to 320 × 200 px.
  await page.goto('/image-tools/jpg-to-webp/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    buffer: await readFile(publishedJpg),
  });
  const photo = await convert(page, 'photo.webp');
  const photoMeta = await sharp(photo).metadata();
  expect(photoMeta).toMatchObject({ format: 'webp', width: 640, height: 400, hasAlpha: false });
  expect(photoMeta.exif).toBeFalsy();
  expect(photoMeta.icc).toBeFalsy();

  await page.getByLabel(/Width/).fill('320');
  const photoFitted = await convert(page, 'photo.webp');
  await expect(sharp(photoFitted).metadata()).resolves.toMatchObject({ format: 'webp', width: 320, height: 200 });
});

test('jpg-to-webp applies stored EXIF orientation: oriented fixture downloads transposed', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/image-tools/jpg-to-webp/');
  await page.locator('input[type=file]').setInputFiles(orientedJpg);
  const out = await convert(page, 'oriented.webp');
  const meta = await sharp(out).metadata();
  expect(meta).toMatchObject({ format: 'webp', width: 24, height: 48, hasAlpha: false });
  expect(meta.exif).toBeFalsy();
  expect(meta.icc).toBeFalsy();
});

test('jpg-to-webp landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/jpg-to-webp/');
    await expect(page.locator('.jw-pair')).toBeVisible();
    await expect(page.locator('.jw-stage img').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for jpg-to-webp stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/jpg-to-webp/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.jw-pair')).toBeHidden();
});
