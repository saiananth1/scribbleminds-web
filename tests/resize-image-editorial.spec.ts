import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const scene = fileURLToPath(new URL('./fixtures/image-tools/scene.png', import.meta.url)); // 120 × 80 RGB
const redTransparent = fileURLToPath(new URL('./fixtures/red-and-transparent.png', import.meta.url)); // 48 × 24 RGBA

async function downloadResized(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Resize image', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

test('resize-image landing has distinct SEO metadata, a fit-vs-fill comparison, a verified worked example, aligned FAQs, and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/resize-image/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page).toHaveTitle('Resize Image by Pixels — Fit, Exact, or Percentage | Scribbleminds');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /Resize an image to exact pixels, fit within a maximum size without distortion, or scale by 1%–400%\. Download a PNG processed on your device\./,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/resize-image\/$/);
  await expect(page.getByRole('heading', { name: 'Resize Image by Pixels', level: 1 })).toBeVisible();

  // The comparison names the fill-and-crop mode this tool does not offer.
  const comparison = page.locator('.tool-comparison table');
  await expect(comparison).toContainText('Fit within dimensions');
  await expect(comparison).toContainText('60 × 60 px box gives 60 × 40 px');
  await expect(comparison).toContainText('Fill-and-crop (cover)');
  await expect(comparison).toContainText('crop to a square first');
  await expect(page.locator('.tool-marketing-stack .trust-list')).toContainText('BMP, or TGA');
  await expect(page.locator('.faq-section')).toContainText('Animated PNG (APNG) and AVIF/HEIC sequences are rejected');

  // The worked example input is replayed through the real controls.
  const example = page.locator('.tool-example');
  await expect(example).toBeVisible();
  const exampleInput = await example.locator('pre').nth(0).innerText();
  const exampleOutput = await example.locator('pre').nth(1).innerText();
  expect(exampleInput).toContain('scene.png — 120 × 80 px');
  expect(exampleInput).toContain('Width (px): 60');
  expect(exampleInput).toContain('Height (px): 60');
  expect(exampleOutput).toContain('scene-resize.png — 60 × 40 px, PNG');

  // The sizing diagram annotates the same 120 × 80 fixture at a shared scale.
  const diagram = page.locator('.rz-diagram');
  await expect(diagram).toBeVisible();
  await expect(diagram.locator('figure')).toHaveCount(4);
  await expect(diagram).toContainText('Original — 120 × 80 px');
  await expect(diagram).toContainText('Fit within 60 × 60 → 60 × 40 px');
  await expect(diagram).toContainText('Exact 60 × 60 → 60 × 60 px');
  await expect(diagram).toContainText('240 × 160 px');
  for (const id of ['sizing-diagram', 'which-mode', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('#limits-and-output')).toBeVisible();
  await expect(page.locator('.rz-limitlist')).toContainText('first displayed frame');
  await expect(page.locator('.rz-limitlist')).toContainText('adds padding');

  // Visible FAQs and structured data align 1:1 without ratings.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const [appNode, faqNode] = jsonLd['@graph'];
  expect(appNode).toMatchObject({
    '@type': 'WebApplication',
    name: 'Resize Image by Pixels',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0 },
  });
  expect(appNode).not.toHaveProperty('aggregateRating');
  expect(appNode).not.toHaveProperty('review');
  expect(faqNode['@type']).toBe('FAQPage');
  expect(faqNode.mainEntity).toHaveLength(6);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.locator('input[type=file]').setInputFiles(scene);
  await page.getByLabel('Resize method', { exact: true }).selectOption('fit');
  await page.getByLabel('Width (px)').fill('60');
  await page.getByLabel('Height (px)').fill('60');
  const fitted = await downloadResized(page, 'scene-resize.png');
  expect(await sharp(fitted).metadata()).toMatchObject({ format: 'png', width: 60, height: 40 });
  expect(exampleOutput).toContain('60 × 40 px');
  await expect(diagram).toBeHidden();
  expect(uploads).toEqual([]);
});

test('resize-image keeps proportions with one exact side, rejects two blank sides, and upscales by percentage with alpha kept', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/resize-image/');

  // Exact with only a width still follows the original proportions.
  await page.locator('input[type=file]').setInputFiles(scene);
  await page.getByLabel('Resize method', { exact: true }).selectOption('exact');
  await page.getByLabel('Width (px)').fill('60');
  const exactOneSide = await downloadResized(page, 'scene-resize.png');
  expect(await sharp(exactOneSide).metadata()).toMatchObject({ format: 'png', width: 60, height: 40 });

  // Exact with both sides forces a square, stretching the 3:2 original.
  await page.getByLabel('Height (px)').fill('60');
  const exactBothSides = await downloadResized(page, 'scene-resize.png');
  expect(await sharp(exactBothSides).metadata()).toMatchObject({ format: 'png', width: 60, height: 60 });

  // Fit can also enlarge proportionally: a 240 × 240 box gives 240 × 160.
  await page.getByLabel('Resize method', { exact: true }).selectOption('fit');
  await page.getByLabel('Width (px)').fill('240');
  await page.getByLabel('Height (px)').fill('240');
  const fittedLarger = await downloadResized(page, 'scene-resize.png');
  expect(await sharp(fittedLarger).metadata()).toMatchObject({ format: 'png', width: 240, height: 160 });

  // Percentage mode can enlarge beyond the original dimensions.
  await page.getByLabel('Resize method', { exact: true }).selectOption('scale');
  await page.getByLabel('Scale (%)').fill('200');
  const enlarged = await downloadResized(page, 'scene-resize.png');
  expect(await sharp(enlarged).metadata()).toMatchObject({ format: 'png', width: 240, height: 160 });

  // Dimension modes require at least one side.
  await page.getByLabel('Resize method', { exact: true }).selectOption('fit');
  await page.getByLabel('Width (px)').fill('');
  await page.getByLabel('Height (px)').fill('');
  await page.getByRole('button', { name: 'Resize image', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(/Check the image settings/);

  // Upscaling a transparent image keeps its alpha channel.
  await page.goto('/image-tools/resize-image/');
  await page.locator('input[type=file]').setInputFiles(redTransparent);
  await page.getByLabel('Resize method', { exact: true }).selectOption('scale');
  await page.getByLabel('Scale (%)').fill('200');
  const enlargedAlpha = await downloadResized(page, 'red-and-transparent-resize.png');
  expect(await sharp(enlargedAlpha).metadata()).toMatchObject({ format: 'png', width: 96, height: 48 });
  expect((await pixel(enlargedAlpha, 24, 24))[3]).toBe(255);
  expect((await pixel(enlargedAlpha, 72, 24))[3]).toBe(0);
});

test('resize-image sizing diagram reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/resize-image/');
    await expect(page.locator('.rz-diagram')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for resize-image stays noindex and preserves its short title', async ({ page }) => {
  await page.goto('/app/resize-image/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await expect(page.locator('main h1')).toHaveText('Resize image');
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});
