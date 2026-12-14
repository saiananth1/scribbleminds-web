import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published worked example (probe-generated, .scratch/upscale-image-probe/probe.mjs):
// scene.png 120x80 (361 B) -> default 2x 240x160 (1,857 B) and max 4x 480x320 (8,510 B),
// Lanczos-equivalent export. Browser (ImageMagick Lanczos) downloads are asserted by
// dimensions/filename/interior pixels, not probe byte counts (different PNG encoder).
const example = (name: string) => fileURLToPath(new URL(`../public/examples/upscale-image/${name}`, import.meta.url));
const scenePng = example('scene.png');
const scene2x = example('scene-upscale.png');
const scene4x = example('scene-upscale-4x.png');
const fixtureScene = fileURLToPath(new URL('./fixtures/image-tools/scene.png', import.meta.url));
const redTransparent = fileURLToPath(new URL('./fixtures/red-and-transparent.png', import.meta.url)); // 48x24 RGBA

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function upscale(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Upscale image', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('upscale-image landing shows measured 2x/4x example, Lanczos honesty, steps, helps/hurts, limits and recovery, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/upscale-image/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/upscale-image\/$/);
  await expect(page.getByRole('heading', { name: /Upscale image/i, level: 1 })).toBeVisible();

  for (const id of ['measured-example', 'interpolation-honesty', 'upscale-steps', 'helps-or-hurts', 'limits-output', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Measured example: original, default 2x and max 4x of the same fixture.
  const strip = page.locator('.us-example');
  await expect(strip.locator('img')).toHaveCount(3);
  const srcs = await strip.locator('img').evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')));
  expect(srcs).toEqual([
    '/examples/upscale-image/scene.png',
    '/examples/upscale-image/scene-upscale.png',
    '/examples/upscale-image/scene-upscale-4x.png',
  ]);
  await expect(strip).toContainText('Original');
  await expect(strip).toContainText('2× — the default');
  await expect(strip).toContainText('4× — the maximum');
  await expect(strip).toContainText('120 × 80 px');
  await expect(strip).toContainText('240 × 160 px');
  await expect(strip).toContainText('480 × 320 px');
  for (const href of await page.locator('.us-downloads a').evaluateAll((links) => links.map((link) => link.getAttribute('href')))) {
    const box = await page.locator(`a[href="${href}"]`).boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }

  // The published probe files really have the stated dimensions, byte counts and colours.
  const published: Array<[string, number, number, number]> = [
    ['scene.png', 120, 80, 361],
    ['scene-upscale.png', 240, 160, 1857],
    ['scene-upscale-4x.png', 480, 320, 8510],
  ];
  for (const [name, width, height, bytes] of published) {
    const file = await readFile(example(name));
    expect(file.length, name).toBe(bytes);
    await expect(sharp(file).metadata(), name).resolves.toMatchObject({ format: 'png', width, height });
  }
  expect(await pixel(await readFile(scenePng), 55, 36)).toEqual([207, 23, 23, 255]); // red block interior, original
  expect(await pixel(await readFile(scene2x), 110, 72)).toEqual([207, 23, 23, 255]); // same interior at 2x
  expect(await pixel(await readFile(scene4x), 220, 144)).toEqual([207, 23, 23, 255]); // same interior at 4x

  // Honesty: measured softness (235 -> 118 -> 70), no AI model, blur/compression not fixed.
  const exampleSection = page.locator('section[aria-labelledby="measured-example"]');
  await expect(exampleSection).toContainText('4 colours');
  await expect(exampleSection).toContainText('13');
  await expect(exampleSection).toContainText('235');
  await expect(exampleSection).toContainText('118');
  await expect(exampleSection).toContainText('70');
  const honesty = page.locator('section[aria-labelledby="interpolation-honesty"]');
  await expect(honesty).toContainText('no AI model');
  await expect(honesty).toContainText('does not invent detail');
  await expect(honesty).toContainText('larger, smoother version of the same blur');

  // Steps quote the real controls; helps/hurts and limits carry the verified caps and examples.
  const steps = page.locator('.us-steps');
  await expect(steps).toContainText('Choose image');
  await expect(steps).toContainText('Enlargement');
  await expect(steps).toContainText('Upscale image');
  await expect(steps).toContainText('scene-upscale.png');
  const helps = page.locator('section[aria-labelledby="helps-or-hurts"]');
  await expect(helps).toContainText('already sharp');
  await expect(helps).toContainText('blur, not size');
  await expect(page.locator('section[aria-labelledby="helps-or-hurts"] a[href="/image-tools/resize-image/"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="helps-or-hurts"] a[href="/image-tools/crop-image/"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="helps-or-hurts"] a[href="/image-tools/compress-image/"]')).toBeVisible();
  const limits = page.locator('section[aria-labelledby="limits-output"]');
  await expect(limits).toContainText('16 MB');
  await expect(limits).toContainText('4,096 px');
  await expect(limits).toContainText('12.5 megapixels');
  await expect(limits).toContainText('1,025 × 80 px');
  await expect(limits).toContainText('4,100 px');
  await expect(limits).toContainText('2,000 × 2,000 px');
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('exceeds the dimension or frame limits');

  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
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

test('upscale-image worked example replays through the real controls: default 2x and maximum 4x, filename and alpha kept', async ({ page }) => {
  test.setTimeout(240_000);

  // Default (no selection change): 2x, 240x160, scene-upscale.png.
  await page.goto('/image-tools/upscale-image/');
  await page.locator('input[type=file]').setInputFiles(fixtureScene);
  const twoX = await upscale(page, 'scene-upscale.png');
  await expect(sharp(twoX).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 160 });
  expect(await pixel(twoX, 110, 80)).toEqual([207, 23, 23, 255]); // red block interior at 2x centre row

  // Maximum factor: 4x, 480x320, same download filename.
  await page.goto('/image-tools/upscale-image/');
  await page.locator('input[type=file]').setInputFiles(fixtureScene);
  await page.getByLabel('Enlargement').selectOption('4');
  const fourX = await upscale(page, 'scene-upscale.png');
  await expect(sharp(fourX).metadata()).resolves.toMatchObject({ format: 'png', width: 480, height: 320 });
  expect(await pixel(fourX, 220, 160)).toEqual([207, 23, 23, 255]);

  // Transparency survives enlargement (48x24 RGBA at 3x -> 144x72), as in tests/image-tools.spec.ts.
  await page.goto('/image-tools/upscale-image/');
  await page.locator('input[type=file]').setInputFiles(redTransparent);
  await page.getByLabel('Enlargement').selectOption('3');
  const alpha = await upscale(page, 'red-and-transparent-upscale.png');
  await expect(sharp(alpha).metadata()).resolves.toMatchObject({ format: 'png', width: 144, height: 72 });
  expect((await pixel(alpha, 24, 24))[3]).toBe(255);
  expect((await pixel(alpha, 120, 24))[3]).toBe(0);
});

test('upscale-image refuses a result over the 4096px side cap and an unreadable file, with no download', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/upscale-image/');

  // Input itself is within caps (1100x100); 4x would be 4400x400 — over the 4,096px side cap.
  const wide = await sharp({ create: { width: 1100, height: 100, channels: 3, background: 'white' } }).png().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'wide.png', mimeType: 'image/png', buffer: wide });
  await page.getByLabel('Enlargement').selectOption('4');
  await page.getByRole('button', { name: 'Upscale image', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/This image exceeds the dimension or frame limits\. Try a smaller image or a shorter animation\./);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  // A non-image named .png is refused as unreadable, not enlarged.
  await page.goto('/image-tools/upscale-image/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.getByRole('button', { name: 'Upscale image', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('upscale-image landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/upscale-image/');
    await expect(page.locator('.us-example')).toBeVisible();
    await expect(page.locator('.us-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for upscale-image stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/upscale-image/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.us-example')).toHaveCount(0);
});
