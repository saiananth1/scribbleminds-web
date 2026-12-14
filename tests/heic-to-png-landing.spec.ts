import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures: still.heic is 48 × 24 px, 514 bytes (no alpha, no ICC); phone-size.heic is
// 4032 × 3024 px, 1,033,000 bytes (EXIF+ICC present). The published still.png beside the
// landing pair is the download this tool produces from still.heic: 48 × 24 px, 126 bytes,
// hasAlpha false, pixel (8,12) = 219,35,35 and (40,12) = white (Node probe with the repo's
// magick-wasm x86 and x64 builds gave byte-identical output; see probe log in .scratch).
// The phone-size PNG byte count (6,905,398) is from the same repo-exact Node probe
// including the ICC-to-sRGB transform; the browser replay below asserts it exactly.
const stillHeic = fileURLToPath(new URL('./fixtures/image-tools/still.heic', import.meta.url));
const phoneSize = fileURLToPath(new URL('./fixtures/image-tools/phone-size.heic', import.meta.url)); // 4032 × 3024, 1,033,000 bytes
const publishedHeic = fileURLToPath(new URL('../public/examples/heic-to-png/still.heic', import.meta.url));
const publishedPng = fileURLToPath(new URL('../public/examples/heic-to-png/still.png', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function convert(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert HEIC to PNG', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('heic-to-png landing shows the lossless example, steps, requirements, PNG-vs-JPG decision and failures, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/heic-to-png/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/heic-to-png\/$/);
  await expect(page.getByRole('heading', { name: 'Convert HEIC to PNG', level: 1 })).toBeVisible();

  // Section shell: jump nav, focusable headings, back-to-tool return.
  for (const [id, label] of [
    ['lossless-choice', 'When PNG wins'],
    ['convert-steps', 'Steps'],
    ['file-requirements', 'File requirements'],
    ['png-or-jpg', 'PNG or JPG?'],
    ['if-it-fails', 'If it fails'],
  ] as const) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
    await expect(page.getByRole('link', { name: label, exact: true }).first()).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Published pair: fixture HEIC as measured facts (browsers cannot preview HEIC) beside
  // the PNG this tool produced from it.
  const result = page.getByRole('img', { name: /produced from still\.heic/ });
  await expect(result).toHaveAttribute('src', '/examples/heic-to-png/still.png');
  await expect.poll(() => result.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(48);
  await expect(page.getByRole('link', { name: 'Download the fixture HEIC (514 bytes)' })).toHaveAttribute('href', '/examples/heic-to-png/still.heic');
  await expect(page.getByRole('link', { name: 'Download its PNG from this tool (126 bytes)' })).toHaveAttribute('href', '/examples/heic-to-png/still.png');
  await expect(page.locator('section[aria-labelledby="lossless-choice"]')).toContainText('48 × 24 px · 514 bytes');
  await expect(page.locator('section[aria-labelledby="lossless-choice"]')).toContainText('219, 35, 35');

  // The published PNG really is still.png from the fixture: size, format, pixels, no alpha.
  const heicBytes = await readFile(publishedHeic);
  const pngBytes = await readFile(publishedPng);
  expect(heicBytes.equals(await readFile(stillHeic))).toBe(true);
  expect(heicBytes.length).toBe(514);
  expect(pngBytes.length).toBe(126);
  expect([...pngBytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]); // PNG signature
  await expect(sharp(pngBytes).metadata()).resolves.toMatchObject({ format: 'png', width: 48, height: 24, hasAlpha: false });
  expect(await pixel(pngBytes, 8, 12)).toEqual([219, 35, 35, 255]);
  expect(await pixel(pngBytes, 40, 12)).toEqual([255, 255, 255, 255]);

  // Steps quote the real controls; requirements carry the verified caps and primary-only rule.
  const steps = page.locator('.hp-steps');
  await expect(steps).toContainText('Choose HEIC');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('24 × 12 px');
  await expect(steps).toContainText('Convert HEIC to PNG');
  const requirements = page.locator('.hp-rows').first();
  await expect(requirements).toContainText('16 MB');
  await expect(requirements).toContainText('4,096 px');
  await expect(requirements).toContainText('12.5 megapixels');
  await expect(requirements).toContainText('Primary image only');
  await expect(requirements).toContainText('HDR gain maps');

  // PNG-vs-JPG decision carries the measured full-size numbers and the sibling link.
  const decision = page.locator('section[aria-labelledby="png-or-jpg"]');
  await expect(decision).toContainText('1,033,000');
  await expect(decision).toContainText('6,905,398');
  await expect(decision).toContainText('1,548,491');
  await expect(decision).toContainText('4032 × 3024 px');
  await expect(page.locator('a[href="/image-tools/heic-to-jpg/"]').first()).toBeVisible();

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

test('heic-to-png worked example replays through the real controls: still.png byte-for-byte, proportional width fit, full-size PNG', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/image-tools/heic-to-png/');
  await page.locator('input[type=file]').setInputFiles(stillHeic);

  // Full size: byte-for-byte the PNG published beside the example pair.
  const full = await convert(page, 'still.png');
  expect(full.equals(await readFile(publishedPng))).toBe(true);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'png', width: 48, height: 24, hasAlpha: false });
  expect(await pixel(full, 8, 12)).toEqual([219, 35, 35, 255]);
  expect(await pixel(full, 40, 12)).toEqual([255, 255, 255, 255]);

  // Width only: fits proportionally to 24 × 12 px (dimensions asserted, bytes not published).
  await page.getByLabel(/Width/).fill('24');
  const fitted = await convert(page, 'still.png');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'png', width: 24, height: 12 });

  // Full-size photo: dimensions kept, PNG larger than the HEIC at the published byte count.
  await page.goto('/image-tools/heic-to-png/');
  await page.locator('input[type=file]').setInputFiles(phoneSize);
  const phone = await convert(page, 'phone-size.png');
  expect(phone.length).toBe(6_905_398);
  const phoneMeta = await sharp(phone).metadata();
  expect(phoneMeta).toMatchObject({ format: 'png', width: 4032, height: 3024, hasAlpha: false });
  expect(phoneMeta.exif).toBeFalsy();
  expect(phoneMeta.icc).toBeFalsy();
});

test('a HEVC sequence brand is refused with the still-only message and no download', async ({ page }) => {
  const sequence = Buffer.from(await readFile(stillHeic));
  sequence.write('avis', 8, 'ascii'); // major brand in the ftyp box read by the identifier
  await page.goto('/image-tools/heic-to-png/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sequence.heic',
    mimeType: 'image/heic',
    buffer: sequence,
  });
  await page.getByRole('button', { name: 'Convert HEIC to PNG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('heic-to-png landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/heic-to-png/');
    await expect(page.locator('.hp-pair')).toBeVisible();
    await expect(page.locator('.hp-stage img')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for heic-to-png stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/heic-to-png/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hp-pair')).toBeHidden();
});
