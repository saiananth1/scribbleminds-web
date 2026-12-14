import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: rgba.avif is 48 × 24 px, 491 bytes, ftyp major brand "avif", sRGB 8-bit
// with alpha and no ICC profile. Decoded pixels: the left half is opaque
// 220, 36, 34 and the right half is fully transparent (0, 0, 0, 0).
// The published rgba.jpg is the code-equivalent Node probe output (repo
// @imagemagick/magick-wasm x86 build, following image-codecs.ts: auto-orient,
// sRGB handling, strip, depth 8, white background with alpha removed, JPG
// quality blank = 92): 48 × 24 px, 320 bytes, no alpha, no profile, left pixel
// (8, 12) = 220, 36, 34 and right pixel (40, 12) = 255, 255, 255.
// Typed quality 75 / 80 / 100 gave 331 / 333 / 327 bytes in the same probe, and
// Width 24 (default quality) gave 24 × 12 px, 344 bytes. Browser byte-equality
// was not proven in the Node probe task, so the live replay below asserts
// format, dimensions, byte length and pixels rather than identical bytes.
const fixtureAvif = fileURLToPath(new URL('./fixtures/image-tools/rgba.avif', import.meta.url));
const publishedAvif = fileURLToPath(new URL('../public/examples/avif-to-jpg/rgba.avif', import.meta.url));
const publishedJpg = fileURLToPath(new URL('../public/examples/avif-to-jpg/rgba.jpg', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

async function convert(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert AVIF to JPG', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('avif-to-jpg landing shows the alpha-on-white pair, still-only rule, HDR honesty, measured quality and failures, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/avif-to-jpg/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/avif-to-jpg\/$/);
  await expect(page.getByRole('heading', { name: 'Convert AVIF to JPG', level: 1 })).toBeVisible();

  // Section shell: jump nav, focusable headings, back-to-tool return.
  for (const [id, label] of [
    ['alpha-on-white', 'Alpha becomes white'],
    ['still-avif-only', 'Still AVIF only'],
    ['hdr-wide-gamut', 'HDR & wide gamut'],
    ['size-quality', 'Size & quality'],
    ['if-it-fails', 'If it fails'],
  ] as const) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
    await expect(page.getByRole('link', { name: label, exact: true }).first()).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Published pair: source shown as measured facts (diagram, not a render) beside
  // the actual JPG this tool produced from it at the default quality.
  const result = page.getByRole('img', { name: /produced from rgba\.avif/ });
  await expect(result).toHaveAttribute('src', '/examples/avif-to-jpg/rgba.jpg');
  await result.scrollIntoViewIfNeeded();
  await expect.poll(() => result.evaluate((img: HTMLImageElement) => img.naturalWidth), { timeout: 15_000 }).toBe(48);
  await expect(page.getByRole('link', { name: 'Download the fixture AVIF (491 bytes)' })).toHaveAttribute('href', '/examples/avif-to-jpg/rgba.avif');
  await expect(page.getByRole('link', { name: 'Download its JPG from this tool (320 bytes)' })).toHaveAttribute('href', '/examples/avif-to-jpg/rgba.jpg');
  const alphaSection = page.locator('section[aria-labelledby="alpha-on-white"]');
  await expect(alphaSection).toContainText('48 × 24 px · 491 bytes');
  await expect(alphaSection).toContainText('220, 36, 34');
  await expect(alphaSection).toContainText('alpha 0');
  await expect(alphaSection).toContainText('255, 255, 255');
  await expect(page.locator('a[href="/image-tools/avif-to-png/"]').first()).toBeVisible();

  // The published pair really is the fixture and its white-flattened JPG.
  const avifBytes = await readFile(publishedAvif);
  const jpgBytes = await readFile(publishedJpg);
  expect(avifBytes.equals(await readFile(fixtureAvif))).toBe(true);
  expect(avifBytes.length).toBe(491);
  expect(avifBytes.subarray(8, 12).toString('ascii')).toBe('avif');
  expect(await pixel(avifBytes, 8, 12)).toEqual([220, 36, 34, 255]);
  expect(await pixel(avifBytes, 40, 12)).toEqual([0, 0, 0, 0]);
  expect(jpgBytes.length).toBe(320);
  expect([...jpgBytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  await expect(sharp(jpgBytes).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 48, height: 24, hasAlpha: false, channels: 3 });
  expect(await pixel(jpgBytes, 8, 12)).toEqual([220, 36, 34, 255]);
  expect(await pixel(jpgBytes, 40, 12)).toEqual([255, 255, 255, 255]);

  // Still-only, HDR honesty and measured size sections carry the verified facts.
  await expect(page.locator('section[aria-labelledby="still-avif-only"]')).toContainText('avis');
  const hdr = page.locator('section[aria-labelledby="hdr-wide-gamut"]');
  await expect(hdr).toContainText('8-bit sRGB');
  await expect(hdr).toContainText('tone-mapping');
  await expect(hdr).toContainText('ICC profile');
  await expect(hdr).toContainText('fixture above proves alpha handling, not HDR handling');
  const size = page.locator('section[aria-labelledby="size-quality"]');
  await expect(size).toContainText('320 bytes');
  await expect(size).toContainText('331 bytes');
  await expect(size).toContainText('333 bytes');
  await expect(size).toContainText('327 bytes');
  await expect(size).toContainText('344 bytes');
  await expect(size).toContainText('12.5 megapixels');
  await expect(size).toContainText('16 MB');
  await expect(page.locator('section[aria-labelledby="size-quality"] a[href="/image-tools/compress-image/"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="size-quality"] a[href="/image-tools/resize-image/"]')).toBeVisible();

  // Failure guidance quotes the real refusal wording, including the sequence rule.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.');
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

test('avif-to-jpg worked example replays through the real controls: transparent half flattened on white, width fit, typed quality, published limits', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/image-tools/avif-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(fixtureAvif);

  // Defaults (quality blank = 92): JPG format and dimensions, white-flattened
  // transparent half, Node-probed byte length. Byte identity is not asserted.
  const full = await convert(page, 'rgba.jpg');
  expect(full.length).toBe(320);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 48, height: 24, hasAlpha: false, channels: 3 });
  expect(await pixel(full, 8, 12)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 40, 12)).toEqual([255, 255, 255, 255]);

  // Width only: fits proportionally to 24 × 12 px.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('24');
  const fitted = await convert(page, 'rgba.jpg');
  expect(fitted.length).toBe(344);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 24, height: 12, hasAlpha: false });

  // Typed quality is still lossy JPEG; on this fixture quality 75 measured larger.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('');
  await page.getByRole('spinbutton', { name: 'JPG quality', exact: true }).fill('75');
  const q75 = await convert(page, 'rgba.jpg');
  expect(q75.length).toBe(331);
  await expect(sharp(q75).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 48, height: 24, hasAlpha: false });
  expect(await pixel(q75, 40, 12)).toEqual([255, 255, 255, 255]);

  // A non-AVIF named .avif is refused as unreadable, not converted.
  await page.goto('/image-tools/avif-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.avif', mimeType: 'image/avif', buffer: Buffer.from('not an avif') });
  await page.getByRole('button', { name: 'Convert AVIF to JPG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('an avis sequence brand is refused with the still-only message and no download', async ({ page }) => {
  const sequence = Buffer.from(await readFile(fixtureAvif));
  sequence.write('avis', 8, 'ascii'); // major brand in the ftyp box read by the identifier
  await page.goto('/image-tools/avif-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sequence.avif',
    mimeType: 'image/avif',
    buffer: sequence,
  });
  await page.getByRole('button', { name: 'Convert AVIF to JPG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('avif-to-jpg landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/avif-to-jpg/');
    await expect(page.locator('.aj-pair')).toBeVisible();
    await expect(page.locator('.aj-stage img')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for avif-to-jpg stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/avif-to-jpg/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.aj-pair')).toHaveCount(0);
});
