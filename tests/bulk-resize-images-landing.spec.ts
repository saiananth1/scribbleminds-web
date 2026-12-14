import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published worked example (probe-generated): three mixed-shape inputs and their Fit 60x60 outputs.
// wide-landscape 240x120 -> 60x30, tall-portrait 80x160 -> 30x60, square-alpha 120x120 -> 60x60.
// Browser (Magick Lanczos) downloads are asserted by dimensions/names/pixels, not probe byte counts.
const example = (name: string) => fileURLToPath(new URL(`../public/examples/bulk-resize-images/${name}`, import.meta.url));
const wideInput = example('wide-landscape.png');
const tallInput = example('tall-portrait.png');
const squareInput = example('square-alpha.png');

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function runBatch(page: Page) {
  await page.getByRole('button', { name: 'Bulk resize images', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download image/ }).first()).toBeVisible({ timeout: 60000 });
}

async function downloadResult(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  expect(download.suggestedFilename()).not.toMatch(/\.zip$/i);
  return readFile((await download.path())!);
}

test('bulk-resize landing shows the mixed-shape worked example, Fit/Exact rules, limits and recovery, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/bulk-resize-images/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/bulk-resize-images\/$/);
  await expect(page.getByRole('heading', { name: /Bulk resize images/i, level: 1 })).toBeVisible();

  for (const id of ['worked-example', 'fit-vs-exact', 'bulk-steps', 'limits-downloads', 'one-file-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Input -> Fit output pairs, in batch order, with the hand-checkable dimensions.
  const batch = page.locator('.br-batch');
  await expect(batch.locator('img')).toHaveCount(6);
  const srcs = await batch.locator('img').evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')));
  expect(srcs).toEqual([
    '/examples/bulk-resize-images/wide-landscape.png',
    '/examples/bulk-resize-images/wide-landscape-resize.png',
    '/examples/bulk-resize-images/tall-portrait.png',
    '/examples/bulk-resize-images/tall-portrait-resize.png',
    '/examples/bulk-resize-images/square-alpha.png',
    '/examples/bulk-resize-images/square-alpha-resize.png',
  ]);
  await expect(batch).toContainText('60 × 30 px');
  await expect(batch).toContainText('30 × 60 px');
  await expect(batch).toContainText('60 × 60 px');

  // The published probe files really have those dimensions (and probe byte counts).
  const published: Array<[string, number, number, number]> = [
    ['wide-landscape.png', 240, 120, 999],
    ['wide-landscape-resize.png', 60, 30, 332],
    ['tall-portrait.png', 80, 160, 559],
    ['tall-portrait-resize.png', 30, 60, 297],
    ['square-alpha.png', 120, 120, 654],
    ['square-alpha-resize.png', 60, 60, 375],
  ];
  for (const [name, width, height, bytes] of published) {
    const file = await readFile(example(name));
    expect(file.length, name).toBe(bytes);
    await expect(sharp(file).metadata(), name).resolves.toMatchObject({ format: 'png', width, height });
  }
  const squareFit = await readFile(example('square-alpha-resize.png'));
  expect(await pixel(squareFit, 5, 30)).toEqual([0, 0, 0, 0]);
  expect(await pixel(squareFit, 54, 30)).toEqual([128, 64, 192, 255]);

  // Worked-example table: Fit differs per shape, Exact forces 60x60, Percentage keeps sizes different.
  const table = page.locator('.br-table').first();
  await expect(table).toContainText('wide-landscape.png');
  await expect(table).toContainText('240 × 120 px');
  await expect(table).toContainText('60 × 30 px');
  await expect(table).toContainText('120 × 60 px');
  await expect(table).toContainText('tall-portrait.png');
  await expect(table).toContainText('80 × 160 px');
  await expect(table).toContainText('30 × 60 px');
  await expect(table).toContainText('40 × 80 px');
  await expect(table).toContainText('square-alpha.png');
  await expect(table).toContainText('120 × 120 px');
  await expect(page.locator('a[href="/examples/bulk-resize-images/wide-landscape.png"]')).toBeVisible();
  await expect(page.locator('a[href="/examples/bulk-resize-images/tall-portrait.png"]')).toBeVisible();
  await expect(page.locator('a[href="/examples/bulk-resize-images/square-alpha.png"]')).toBeVisible();
  for (const href of await page.locator('.br-downloads a').evaluateAll((links) => links.map((link) => link.getAttribute('href')))) {
    const box = await page.locator(`a[href="${href}"]`).boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }

  // Fit vs Exact, steps quoting real controls, limits, and the no-ZIP rule.
  const comparison = page.locator('section[aria-labelledby="fit-vs-exact"]');
  await expect(comparison).toContainText('Exact dimensions');
  await expect(comparison).toContainText('stretched taller');
  await expect(comparison).toContainText('Percentage of original');
  await expect(comparison).toContainText('same percentage, different sizes');
  const steps = page.locator('.br-steps');
  await expect(steps).toContainText('Choose images');
  await expect(steps).toContainText('Resize method');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Scale (%)');
  await expect(steps).toContainText('Bulk resize images');
  await expect(steps).toContainText('no ZIP download');
  await expect(steps).toContainText('name-resize-2.png');
  const limits = page.locator('section[aria-labelledby="limits-downloads"]');
  await expect(limits).toContainText('1 to 10 files');
  await expect(limits).toContainText('16 MiB per file');
  await expect(limits).toContainText('32 MiB');
  await expect(limits).toContainText('48 MiB');
  await expect(limits).toContainText('4,096 px');
  await expect(limits).toContainText('12.5 megapixels');
  await expect(limits).toContainText('48 frames');
  await expect(limits).toContainText('‹name›-resize.png');
  await expect(page.locator('section[aria-labelledby="one-file-fails"]')).toContainText('could not be included');
  await expect(page.locator('section[aria-labelledby="one-file-fails"]')).toContainText('Check the image settings and try again.');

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

test('bulk-resize worked example replays through the real controls: Fit 60x60 gives 60x30, 30x60 and 60x60 as separate PNGs', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/bulk-resize-images/');
  await page.locator('input[type=file]').setInputFiles([wideInput, tallInput, squareInput]);
  await page.getByLabel('Resize method', { exact: true }).selectOption('fit');
  await page.getByLabel('Width (px)').fill('60');
  await page.getByLabel('Height (px)').fill('60');
  await runBatch(page);

  const wide = await downloadResult(page, 'wide-landscape-resize.png');
  await expect(sharp(wide).metadata()).resolves.toMatchObject({ format: 'png', width: 60, height: 30 });
  expect(await pixel(wide, 12, 15)).toEqual([224, 49, 49, 255]);

  const tall = await downloadResult(page, 'tall-portrait-resize.png');
  await expect(sharp(tall).metadata()).resolves.toMatchObject({ format: 'png', width: 30, height: 60 });
  expect(await pixel(tall, 12, 30)).toEqual([240, 140, 32, 255]);

  const square = await downloadResult(page, 'square-alpha-resize.png');
  await expect(sharp(square).metadata()).resolves.toMatchObject({ format: 'png', width: 60, height: 60, hasAlpha: true });
  expect(await pixel(square, 5, 30)).toEqual([0, 0, 0, 0]);
  expect(await pixel(square, 54, 30)).toEqual([128, 64, 192, 255]);

  await expect(page.getByRole('link', { name: /\.zip/i })).toHaveCount(0);
});

test('bulk-resize Exact 60x60 forces every file to 60x60, stretching the wide and tall shapes', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/bulk-resize-images/');
  await page.locator('input[type=file]').setInputFiles([wideInput, tallInput, squareInput]);
  await page.getByLabel('Resize method', { exact: true }).selectOption('exact');
  await page.getByLabel('Width (px)').fill('60');
  await page.getByLabel('Height (px)').fill('60');
  await runBatch(page);

  for (const filename of ['wide-landscape-resize.png', 'tall-portrait-resize.png', 'square-alpha-resize.png']) {
    const bytes = await downloadResult(page, filename);
    await expect(sharp(bytes).metadata(), filename).resolves.toMatchObject({ format: 'png', width: 60, height: 60 });
  }
});

test('bulk-resize skips one bad file with a named warning but keeps valid downloads, while blank dimensions stop the whole run', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/bulk-resize-images/');
  await page.locator('input[type=file]').setInputFiles([
    { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('broken') },
    { name: 'wide-landscape.png', mimeType: 'image/png', buffer: await readFile(wideInput) },
  ]);
  await page.getByLabel('Resize method', { exact: true }).selectOption('scale');
  await page.getByLabel('Scale (%)').fill('50');
  await runBatch(page);
  await expect(page.getByRole('alert')).toHaveText(/broken\.png.+could not be read/);
  const valid = await downloadResult(page, 'wide-landscape-resize.png');
  await expect(sharp(valid).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 60 });

  // Settings errors are not per-file: blank Fit dimensions abort with no downloads.
  await page.goto('/image-tools/bulk-resize-images/');
  await page.locator('input[type=file]').setInputFiles([wideInput, tallInput]);
  await page.getByLabel('Resize method', { exact: true }).selectOption('fit');
  await page.getByLabel('Width (px)').fill('');
  await page.getByLabel('Height (px)').fill('');
  await page.getByRole('button', { name: 'Bulk resize images', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/Check the image settings and try again\./);
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);
});

test('bulk-resize landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/bulk-resize-images/');
    await expect(page.locator('.br-batch')).toBeVisible();
    await expect(page.locator('.br-table').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for bulk-resize-images stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/bulk-resize-images/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.br-batch')).toHaveCount(0);
});
