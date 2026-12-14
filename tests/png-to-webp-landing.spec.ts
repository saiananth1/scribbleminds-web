import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures: red-and-transparent.png is 48 × 24 px, 109 bytes (RGBA; left half
// 220,35,35 at alpha 255, right half 0,0,0 at alpha 0, no acTL chunk);
// scene.png is 120 × 80 px, 361 bytes (opaque, no alpha). The published
// red-and-transparent.webp beside the landing pair is the download this tool
// produces from the fixture with the quality field blank (lossless): 48 × 24 px,
// 48 bytes, hasAlpha true, pixel (8,12) = 220,35,35,255 and (24,12)/(40,12) =
// 0,0,0,0. Node probes with the repo's magick-wasm x86 (browser variant) build,
// replicating image-codecs.ts readImages + prepareOutput (quality = typed ?? 100,
// lossless define only when quality is undefined, method 3), gave byte-identical
// default output to the published file; explicit quality 92 gave 148 bytes with
// pixel (8,12) = 222,35,34,255 and edge pixel (24,12) = 34,0,0,0, and explicit
// 100 gave 142 bytes with the same opaque shift (any typed quality is lossy).
// Scene figures are from the same code-equivalent probe: lossless (blank) 102
// bytes fully opaque with exact pixels, quality 92 1,298 bytes with pixel
// (24,12) shifting from 20,92,174 to 34,90,151; the browser replays below
// assert the default byte-exactly and the typed lengths/pixels exactly.
const redPng = fileURLToPath(new URL('./fixtures/red-and-transparent.png', import.meta.url));
const scenePng = fileURLToPath(new URL('./fixtures/image-tools/scene.png', import.meta.url));
const apngPng = fileURLToPath(new URL('./fixtures/image-tools/motion-apng.png', import.meta.url));
const publishedPng = fileURLToPath(new URL('../public/examples/png-to-webp/red-and-transparent.png', import.meta.url));
const publishedWebp = fileURLToPath(new URL('../public/examples/png-to-webp/red-and-transparent.webp', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function convert(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert PNG to WebP', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('png-to-webp landing shows the lossless-default example, steps, requirements, WebP-vs-PNG decision and failures, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/png-to-webp/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/png-to-webp\/$/);
  await expect(page.getByRole('heading', { name: 'Convert PNG to WebP', level: 1 })).toBeVisible();

  // Section shell: jump nav, focusable headings, back-to-tool return.
  for (const [id, label] of [
    ['blank-is-lossless', 'Blank means lossless'],
    ['convert-steps', 'Steps'],
    ['file-requirements', 'File requirements'],
    ['webp-or-png', 'WebP or PNG?'],
    ['if-it-fails', 'If it fails'],
  ] as const) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
    await expect(page.getByRole('link', { name: label, exact: true }).first()).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Published pair: the transparent fixture PNG beside the lossless-default WebP
  // this tool produced from it, both shown on a checkerboard for the alpha.
  const result = page.getByRole('img', { name: /produced from red-and-transparent\.png/ });
  await expect(result).toHaveAttribute('src', '/examples/png-to-webp/red-and-transparent.webp');
  await expect.poll(() => result.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(48);
  await expect(page.getByRole('link', { name: 'Download the fixture PNG (109 bytes)' })).toHaveAttribute('href', '/examples/png-to-webp/red-and-transparent.png');
  await expect(page.getByRole('link', { name: 'Download its WebP from this tool (48 bytes)' })).toHaveAttribute('href', '/examples/png-to-webp/red-and-transparent.webp');
  await expect(page.locator('section[aria-labelledby="blank-is-lossless"]')).toContainText('48 × 24 px · 109 bytes');
  await expect(page.locator('section[aria-labelledby="blank-is-lossless"]')).toContainText('220, 35, 35');
  await expect(page.locator('section[aria-labelledby="blank-is-lossless"]')).toContainText('typing 100 is not the same');

  // The published WebP really is the lossless WebP from the fixture: size, format, alpha, pixels.
  const pngBytes = await readFile(publishedPng);
  const webpBytes = await readFile(publishedWebp);
  expect(pngBytes.equals(await readFile(redPng))).toBe(true);
  expect(pngBytes.length).toBe(109);
  expect(webpBytes.length).toBe(48);
  expect(webpBytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(webpBytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
  await expect(sharp(webpBytes).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 24, hasAlpha: true });
  expect(await pixel(webpBytes, 8, 12)).toEqual([220, 35, 35, 255]);
  expect(await pixel(webpBytes, 24, 12)).toEqual([0, 0, 0, 0]);
  expect(await pixel(webpBytes, 40, 12)).toEqual([0, 0, 0, 0]);

  // Steps quote the real controls; requirements carry the verified caps and still-only (APNG) rule.
  const steps = page.locator('.pw-steps');
  await expect(steps).toContainText('Choose PNG');
  await expect(steps).toContainText('WebP quality');
  await expect(steps).toContainText('24 × 12 px');
  await expect(steps).toContainText('Convert PNG to WebP');
  const requirements = page.locator('.pw-rows').first();
  await expect(requirements).toContainText('16 MB');
  await expect(requirements).toContainText('4,096 px');
  await expect(requirements).toContainText('12.5 megapixels');
  await expect(requirements).toContainText('APNG rejected');
  await expect(requirements).toContainText('acTL');
  await expect(requirements).toContainText('not flattened');

  // WebP-vs-PNG decision carries the measured numbers for both fixtures and the sibling links.
  const decision = page.locator('section[aria-labelledby="webp-or-png"]');
  await expect(decision).toContainText('109');
  await expect(decision).toContainText('48 bytes');
  await expect(decision).toContainText('148 bytes');
  await expect(decision).toContainText('361');
  await expect(decision).toContainText('102 bytes');
  await expect(decision).toContainText('1,298 bytes');
  await expect(decision).toContainText('120 × 80 px');
  await expect(page.locator('a[href="/image-tools/png-to-jpg/"]').first()).toBeVisible();
  await expect(page.locator('a[href="/image-tools/webp-to-png/"]').first()).toBeVisible();

  // Failure guidance quotes the real refusal wording, including the APNG sequence message and caps.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.');
  await expect(failures).toContainText('This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.');
  await expect(failures).toContainText('acTL');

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

test('png-to-webp worked example replays through the real controls: lossless WebP byte-for-byte with alpha intact, typed quality is lossy, opaque scene stays opaque', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/image-tools/png-to-webp/');
  await page.locator('input[type=file]').setInputFiles(redPng);

  // Quality blank: byte-for-byte the lossless WebP published beside the example pair.
  const full = await convert(page, 'red-and-transparent.webp');
  expect(full.equals(await readFile(publishedWebp))).toBe(true);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 24, hasAlpha: true });
  expect(await pixel(full, 8, 12)).toEqual([220, 35, 35, 255]);
  expect(await pixel(full, 24, 12)).toEqual([0, 0, 0, 0]);
  expect(await pixel(full, 40, 12)).toEqual([0, 0, 0, 0]);

  // Typed quality is lossy even at 100: different bytes, shifted opaque pixel (Node-probed values).
  // Alpha itself stays 0 on the transparent side; only invisible RGB under alpha 0 moves at the edge.
  await page.getByLabel(/WebP quality/i).fill('92');
  const lossy92 = await convert(page, 'red-and-transparent.webp');
  expect(lossy92.equals(full)).toBe(false);
  expect(lossy92.length).toBe(148);
  await expect(sharp(lossy92).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 24, hasAlpha: true });
  expect(await pixel(lossy92, 8, 12)).toEqual([222, 35, 34, 255]);
  expect(await pixel(lossy92, 24, 12)).toEqual([34, 0, 0, 0]);
  expect(await pixel(lossy92, 40, 12)).toEqual([0, 0, 0, 0]);

  await page.getByLabel(/WebP quality/i).fill('100');
  const lossy100 = await convert(page, 'red-and-transparent.webp');
  expect(lossy100.equals(full)).toBe(false);
  expect(lossy100.length).toBe(142);
  expect(await pixel(lossy100, 8, 12)).toEqual([222, 35, 34, 255]);

  // Width only (quality cleared back to the lossless default): fits proportionally to 24 × 12 px, alpha kept.
  await page.getByLabel(/WebP quality/i).fill('');
  await page.getByLabel(/Width/).fill('24');
  const fitted = await convert(page, 'red-and-transparent.webp');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'webp', width: 24, height: 12, hasAlpha: true });

  // Opaque fixture: blank quality is the published lossless byte count with exact pixels and no alpha;
  // typed quality 92 is the published lossy byte count with a shifted blue pixel.
  await page.goto('/image-tools/png-to-webp/');
  await page.locator('input[type=file]').setInputFiles(scenePng);
  const scene = await convert(page, 'scene.webp');
  expect(scene.length).toBe(102);
  await expect(sharp(scene).metadata()).resolves.toMatchObject({ format: 'webp', width: 120, height: 80, hasAlpha: false });
  expect(await pixel(scene, 24, 12)).toEqual([20, 92, 174, 255]);

  await page.getByLabel(/WebP quality/i).fill('92');
  const scene92 = await convert(page, 'scene.webp');
  expect(scene92.length).toBe(1_298);
  await expect(sharp(scene92).metadata()).resolves.toMatchObject({ format: 'webp', width: 120, height: 80, hasAlpha: false });
  expect(await pixel(scene92, 24, 12)).toEqual([34, 90, 151, 255]);
});

test('an animated PNG (APNG) is refused with the still-only message and no download', async ({ page }) => {
  await page.goto('/image-tools/png-to-webp/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'motion-apng.png',
    mimeType: 'image/png',
    buffer: await readFile(apngPng),
  });
  await page.getByRole('button', { name: 'Convert PNG to WebP', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('png-to-webp landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/png-to-webp/');
    await expect(page.locator('.pw-pair')).toBeVisible();
    await expect(page.locator('.pw-stage img').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for png-to-webp stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/png-to-webp/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pw-pair')).toBeHidden();
});
