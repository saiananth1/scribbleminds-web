import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures: still.heic is 48 × 24 px, 514 bytes (no alpha, no ICC); phone-size.heic is
// 4032 × 3024 px, 1,033,000 bytes (EXIF+ICC present). The published still.webp beside the
// landing pair is the download this tool produces from still.heic with the quality field
// blank (lossless): 48 × 24 px, 84 bytes, hasAlpha false, pixel (8,12) = 219,35,35 and
// (40,12) = white. Node probes with the repo's magick-wasm x86 (browser variant) and x64
// builds gave byte-identical default output; explicit quality 92 gave 108 bytes with pixel
// (8,12) = 219,34,35 and explicit 100 gave 106 bytes with the same shifted pixel (any typed
// quality is lossy per image-codecs.ts). Phone-size figures are from the repo-exact x86
// Node probe including the ICC-to-sRGB transform: lossless (blank) 4,173,880 bytes,
// quality 92 734,708 bytes; the browser replays below assert both exactly.
const stillHeic = fileURLToPath(new URL('./fixtures/image-tools/still.heic', import.meta.url));
const phoneSize = fileURLToPath(new URL('./fixtures/image-tools/phone-size.heic', import.meta.url)); // 4032 × 3024, 1,033,000 bytes
const publishedHeic = fileURLToPath(new URL('../public/examples/heic-to-webp/still.heic', import.meta.url));
const publishedWebp = fileURLToPath(new URL('../public/examples/heic-to-webp/still.webp', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function convert(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert HEIC to WebP', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('heic-to-webp landing shows the lossless-default example, steps, requirements, WebP-vs-JPG decision and failures, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/heic-to-webp/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/heic-to-webp\/$/);
  await expect(page.getByRole('heading', { name: 'Convert HEIC to WebP', level: 1 })).toBeVisible();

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

  // Published pair: fixture HEIC as measured facts (browsers cannot preview HEIC) beside
  // the lossless-default WebP this tool produced from it.
  const result = page.getByRole('img', { name: /produced from still\.heic/ });
  await expect(result).toHaveAttribute('src', '/examples/heic-to-webp/still.webp');
  await expect.poll(() => result.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(48);
  await expect(page.getByRole('link', { name: 'Download the fixture HEIC (514 bytes)' })).toHaveAttribute('href', '/examples/heic-to-webp/still.heic');
  await expect(page.getByRole('link', { name: 'Download its WebP from this tool (84 bytes)' })).toHaveAttribute('href', '/examples/heic-to-webp/still.webp');
  await expect(page.locator('section[aria-labelledby="blank-is-lossless"]')).toContainText('48 × 24 px · 514 bytes');
  await expect(page.locator('section[aria-labelledby="blank-is-lossless"]')).toContainText('219, 35, 35');
  await expect(page.locator('section[aria-labelledby="blank-is-lossless"]')).toContainText('typing 100 is not the same');

  // The published WebP really is the lossless still.webp from the fixture: size, format, pixels, no alpha.
  const heicBytes = await readFile(publishedHeic);
  const webpBytes = await readFile(publishedWebp);
  expect(heicBytes.equals(await readFile(stillHeic))).toBe(true);
  expect(heicBytes.length).toBe(514);
  expect(webpBytes.length).toBe(84);
  expect(webpBytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(webpBytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
  await expect(sharp(webpBytes).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 24, hasAlpha: false });
  expect(await pixel(webpBytes, 8, 12)).toEqual([219, 35, 35, 255]);
  expect(await pixel(webpBytes, 40, 12)).toEqual([255, 255, 255, 255]);

  // Steps quote the real controls; requirements carry the verified caps and primary-only rule.
  const steps = page.locator('.hw-steps');
  await expect(steps).toContainText('Choose HEIC');
  await expect(steps).toContainText('WebP quality');
  await expect(steps).toContainText('24 × 12 px');
  await expect(steps).toContainText('Convert HEIC to WebP');
  const requirements = page.locator('.hw-rows').first();
  await expect(requirements).toContainText('16 MB');
  await expect(requirements).toContainText('4,096 px');
  await expect(requirements).toContainText('12.5 megapixels');
  await expect(requirements).toContainText('Primary image only');
  await expect(requirements).toContainText('HDR gain maps');
  await expect(requirements).toContainText('no alpha channel to keep');

  // WebP-vs-JPG decision carries the measured full-size numbers and the sibling links.
  const decision = page.locator('section[aria-labelledby="webp-or-jpg"]');
  await expect(decision).toContainText('1,033,000');
  await expect(decision).toContainText('4,173,880');
  await expect(decision).toContainText('734,708');
  await expect(decision).toContainText('1,548,491');
  await expect(decision).toContainText('4032 × 3024 px');
  await expect(page.locator('a[href="/image-tools/heic-to-jpg/"]').first()).toBeVisible();
  await expect(page.locator('a[href="/image-tools/heic-to-png/"]').first()).toBeVisible();

  // Failure guidance quotes the real refusal wording, including sequence brands and caps.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.');
  await expect(failures).toContainText('This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.');
  await expect(failures).toContainText('avis');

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

test('heic-to-webp worked example replays through the real controls: lossless still.webp byte-for-byte, typed quality is lossy, full-size defaults', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/image-tools/heic-to-webp/');
  await page.locator('input[type=file]').setInputFiles(stillHeic);

  // Quality blank: byte-for-byte the lossless WebP published beside the example pair.
  const full = await convert(page, 'still.webp');
  expect(full.equals(await readFile(publishedWebp))).toBe(true);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 24, hasAlpha: false });
  expect(await pixel(full, 8, 12)).toEqual([219, 35, 35, 255]);
  expect(await pixel(full, 40, 12)).toEqual([255, 255, 255, 255]);

  // Typed quality is lossy even at 100: different bytes, shifted pixel (Node-probed values).
  await page.getByLabel(/WebP quality/i).fill('92');
  const lossy92 = await convert(page, 'still.webp');
  expect(lossy92.equals(full)).toBe(false);
  expect(lossy92.length).toBe(108);
  await expect(sharp(lossy92).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 24 });
  expect(await pixel(lossy92, 8, 12)).toEqual([219, 34, 35, 255]);

  await page.getByLabel(/WebP quality/i).fill('100');
  const lossy100 = await convert(page, 'still.webp');
  expect(lossy100.equals(full)).toBe(false);
  expect(lossy100.length).toBe(106);
  expect(await pixel(lossy100, 8, 12)).toEqual([219, 34, 35, 255]);

  // Width only (quality cleared back to the lossless default): fits proportionally to 24 × 12 px.
  await page.getByLabel(/WebP quality/i).fill('');
  await page.getByLabel(/Width/).fill('24');
  const fitted = await convert(page, 'still.webp');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'webp', width: 24, height: 12 });

  // Full-size photo: blank quality is the published lossless byte count; quality 92 the published lossy count.
  await page.goto('/image-tools/heic-to-webp/');
  await page.locator('input[type=file]').setInputFiles(phoneSize);
  const phone = await convert(page, 'phone-size.webp');
  expect(phone.length).toBe(4_173_880);
  const phoneMeta = await sharp(phone).metadata();
  expect(phoneMeta).toMatchObject({ format: 'webp', width: 4032, height: 3024, hasAlpha: false });
  expect(phoneMeta.exif).toBeFalsy();
  expect(phoneMeta.icc).toBeFalsy();

  await page.getByLabel(/WebP quality/i).fill('92');
  const phone92 = await convert(page, 'phone-size.webp');
  expect(phone92.length).toBe(734_708);
  await expect(sharp(phone92).metadata()).resolves.toMatchObject({ format: 'webp', width: 4032, height: 3024, hasAlpha: false });
});

test('a HEVC sequence brand is refused with the still-only message and no download', async ({ page }) => {
  const sequence = Buffer.from(await readFile(stillHeic));
  sequence.write('avis', 8, 'ascii'); // major brand in the ftyp box read by the identifier
  await page.goto('/image-tools/heic-to-webp/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sequence.heic',
    mimeType: 'image/heic',
    buffer: sequence,
  });
  await page.getByRole('button', { name: 'Convert HEIC to WebP', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('heic-to-webp landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/heic-to-webp/');
    await expect(page.locator('.hw-pair')).toBeVisible();
    await expect(page.locator('.hw-stage img')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for heic-to-webp stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/heic-to-webp/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hw-pair')).toBeHidden();
});
