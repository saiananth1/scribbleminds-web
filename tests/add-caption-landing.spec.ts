import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Worked example: the repo 120 × 80 px scene.png fixture with the caption "Harbour".
// Processor (src/tools/suite/images-extras.ts, add-caption): bar height
// round(80 × 0.14) + 24 = 35 px, text 16 px, output 120 × 115 px, bar #111827.
// Probe mirrors in .scratch/add-caption-probe/probe.mjs (sharp geometry; glyphs
// differ from the browser canvas, so live text pixels are asserted as a range).
const fixtureScene = fileURLToPath(new URL('./fixtures/examples/add-caption/scene.png', import.meta.url));
const fixtureBottom = fileURLToPath(new URL('./fixtures/examples/add-caption/scene-captioned.png', import.meta.url));
const fixtureTop = fileURLToPath(new URL('./fixtures/examples/add-caption/scene-captioned-top.png', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
  /entirely on your device/i,
  /100% local/i,
];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function whiteInBand(buffer: Buffer, y0: number, y1: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let count = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < info.width; x++) {
      const o = (y * info.width + x) * 4;
      if (data[o] > 200 && data[o + 1] > 200 && data[o + 2] > 200) count++;
    }
  }
  return count;
}

async function caption(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Add Caption', exact: true }).click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('add-caption landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/add-caption/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/add-caption\/$/);
  await expect(page.getByRole('heading', { name: 'Add Caption', level: 1 })).toBeVisible();

  // Section shell: section headings focusable, back-to-tool link, technical detail closed.
  for (const id of ['caption-steps', 'caption-bar', 'limits-output', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.ac-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No trust phrases anywhere in the visible guide copy.
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // Steps quote the real controls; the worked example carries the verified numbers.
  const steps = page.locator('.ac-steps');
  await expect(steps).toContainText('Choose file(s)');
  await expect(steps).toContainText('Caption text');
  await expect(steps).toContainText('Position');
  await expect(steps).toContainText('Add Caption');
  const worked = page.locator('section[aria-labelledby="caption-bar"]');
  await expect(worked).toContainText('120 × 80');
  await expect(worked).toContainText('120 × 115');
  await expect(worked).toContainText('35 px');
  await expect(worked).toContainText('#111827');
  await expect(worked).toContainText('rgb(207, 23, 23)');
  await expect(worked).toContainText('no colour, font or size controls');
  const limits = page.locator('section[aria-labelledby="limits-output"]');
  await expect(limits).toContainText('40 megapixels');
  await expect(limits).toContainText('your-file-captioned.png');
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('Enter a caption.');
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('40-megapixel browser canvas limit');

  // Probe fixtures match the quoted worked example exactly (geometry and bar colour).
  const scene = await readFile(fixtureScene);
  const bottom = await readFile(fixtureBottom);
  const top = await readFile(fixtureTop);
  await expect(sharp(scene).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });
  await expect(sharp(bottom).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 115 });
  await expect(sharp(top).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 115 });
  expect(await pixel(scene, 50, 35)).toEqual([207, 23, 23, 255]);
  expect(await pixel(bottom, 50, 35)).toEqual([207, 23, 23, 255]); // picture pixel unchanged
  expect(await pixel(bottom, 2, 112)).toEqual([17, 24, 39, 255]); // bottom bar #111827
  expect(await pixel(bottom, 60, 80)).toEqual([17, 24, 39, 255]); // first bar row
  expect(await pixel(top, 2, 2)).toEqual([17, 24, 39, 255]); // top bar #111827
  expect(await pixel(top, 50, 70)).toEqual([207, 23, 23, 255]); // picture shifted down 35 px
  expect(await whiteInBand(bottom, 80, 115)).toBeGreaterThan(50); // caption text present

  // Visible FAQs and structured data align 1:1 when an FAQ node is emitted.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph']?.find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  const visibleFaqs = await page.locator('.faq-item').count();
  if (faqNode) {
    expect(faqNode.mainEntity).toHaveLength(visibleFaqs);
    expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
      await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
    );
  } else {
    expect(visibleFaqs).toBe(0);
  }

  expect(uploads).toEqual([]);
});

test('add-caption fixture runs through the real controls: bottom and top bars, verified pixels, refusals', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto('/image-tools/add-caption/');
  await page.locator('input[type=file]').setInputFiles(fixtureScene);
  await page.getByLabel(/Caption text/).fill('Harbour');

  // Bottom (default): 120 × 115 PNG, dark bar, picture pixel preserved, white text in band.
  const bottom = await caption(page, 'scene-captioned.png');
  await expect(sharp(bottom).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 115 });
  expect(await pixel(bottom, 50, 35)).toEqual([207, 23, 23, 255]);
  expect(await pixel(bottom, 2, 112)).toEqual([17, 24, 39, 255]);
  expect(await pixel(bottom, 60, 80)).toEqual([17, 24, 39, 255]);
  expect(await whiteInBand(bottom, 80, 115)).toBeGreaterThan(30);
  await expect(page.locator('[data-wb-meta]')).toContainText('Caption “Harbour” added at the bottom.');

  // Top: same dimensions, bar first, picture shifted down by the 35 px bar.
  await page.locator('[name="position"]').selectOption('top');
  const top = await caption(page, 'scene-captioned.png');
  await expect(sharp(top).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 115 });
  expect(await pixel(top, 2, 2)).toEqual([17, 24, 39, 255]);
  expect(await pixel(top, 50, 70)).toEqual([207, 23, 23, 255]);
  expect(await whiteInBand(top, 0, 35)).toBeGreaterThan(30);
  await expect(page.locator('[data-wb-meta]')).toContainText('added at the top.');

  // Empty caption is refused with the published message and produces no download.
  // Reload first: the workbench keeps the previous run's download visible after a refused rerun.
  await page.goto('/image-tools/add-caption/');
  await page.locator('input[type=file]').setInputFiles(fixtureScene);
  await page.getByRole('button', { name: 'Add Caption', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/Enter a caption\./);
  await expect(page.getByRole('link', { name: /Download scene-captioned\.png/ })).toBeHidden();

  // A picture whose captioned canvas passes 40 megapixels is refused with the published message.
  await page.goto('/image-tools/add-caption/');
  const huge = await sharp({ create: { width: 10000, height: 4001, channels: 3, background: 'white' } }).png().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.png', mimeType: 'image/png', buffer: huge });
  await page.getByLabel(/Caption text/).fill('Harbour');
  await page.getByRole('button', { name: 'Add Caption', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/Image exceeds the 40-megapixel browser canvas limit\./);
  await expect(page.getByRole('link', { name: /Download .*huge.*\.png/ })).toBeHidden();

  expect(uploads).toEqual([]);
});

test('add-caption landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/add-caption/');
    await expectPublicGuide(page);
    await expect(page.locator('.ac-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for add-caption stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/add-caption/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ac-diagram')).toHaveCount(0);
});

test('a long caption leaves both edges of the bar clear', async ({ page }) => {
  await page.goto('/app/add-caption/');
  await page.locator('input[type=file]').setInputFiles(fixtureScene);
  await page.getByLabel(/Caption text/).fill('W'.repeat(25));
  const png = await caption(page, 'scene-captioned.png');
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let letters = 0;
  for (let y = 80; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[4 * (y * info.width + x)] > 50) {
        expect(Math.min(x, info.width - x - 1)).toBeGreaterThanOrEqual(3);
        letters++;
      }
    }
  }
  expect(letters).toBeGreaterThan(30);
});
