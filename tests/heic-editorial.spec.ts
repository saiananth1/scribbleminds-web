import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const phoneSize = fileURLToPath(new URL('./fixtures/image-tools/phone-size.heic', import.meta.url)); // 4032 × 3024, 1,033,000 bytes
const stillHeic = fileURLToPath(new URL('./fixtures/image-tools/still.heic', import.meta.url)); // 48 × 24, 514 bytes
const publishedHeic = fileURLToPath(new URL('../public/examples/heic-to-jpg/still.heic', import.meta.url));
const publishedJpg = fileURLToPath(new URL('../public/examples/heic-to-jpg/still.jpg', import.meta.url));

async function convertHeic(page: Page) {
  await page.getByRole('button', { name: 'Convert HEIC to JPG', exact: true }).click();
  const link = page.getByRole('link', { name: 'Download image phone-size.jpg', exact: true });
  await expect(link).toBeVisible({ timeout: 120000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('phone-size.jpg');
  return readFile((await download.path())!);
}

test('heic-to-jpg landing has distinct SEO metadata, a measured worked example, aligned FAQs, and 320px layout', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/heic-to-jpg/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page).toHaveTitle(/Convert HEIC to JPG for Upload Forms — iPhone Photos/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /Convert a still iPhone HEIC photo to JPG in your browser for forms and Windows\. Keeps full dimensions, removes GPS metadata, no upload or sign-up\./,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/heic-to-jpg\/$/);
  await expect(page.getByRole('heading', { name: 'Convert HEIC to JPG', level: 1 })).toBeVisible();

  // Bespoke landing sections: focusable headings wired into the jump nav.
  for (const [id, label] of [
    ['upright-jpg-check', 'Upright & real JPEG'],
    ['still-photo-only', 'Still photos only'],
    ['size-controls', 'Size controls'],
    ['form-still-rejects', 'Form still rejects it'],
  ] as const) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.getByRole('link', { name: label, exact: true }).first()).toBeVisible();
  }
  // The published pair: a fixture HEIC shown as measured facts (browsers
  // cannot preview HEIC) beside the JPG this tool produced from it.
  const result = page.getByRole('img', { name: /produced from still\.heic/ });
  await expect(result).toHaveAttribute('src', '/examples/heic-to-jpg/still.jpg');
  await expect.poll(() => result.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(48);
  await expect(page.getByRole('link', { name: 'Download the fixture HEIC (514 bytes)' })).toHaveAttribute('href', '/examples/heic-to-jpg/still.heic');
  await expect(page.getByRole('link', { name: 'Download its JPG from this tool (324 bytes)' })).toHaveAttribute('href', '/examples/heic-to-jpg/still.jpg');
  await expect(page.locator('section[aria-labelledby="upright-jpg-check"]')).toContainText('48 × 24 px · 514 bytes');
  await expect(page.locator('section[aria-labelledby="upright-jpg-check"]')).toContainText('219, 35, 35');

  // Measured full-size example now lives in the size-controls table.
  const sizes = page.locator('section[aria-labelledby="size-controls"]');
  await expect(sizes).toContainText('1,548,491');
  await expect(sizes).toContainText('551,943');
  await expect(sizes).toContainText('413,959');
  await expect(sizes).toContainText('2016 × 1512 px');

  // Upload-form troubleshooting quotes the real refusal wording.
  const trouble = page.locator('section[aria-labelledby="form-still-rejects"]');
  await expect(trouble).toContainText('This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.');
  await expect(page.locator('section[aria-labelledby="still-photo-only"]')).toContainText(
    'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  );

  // FAQ parity with the definition marketing copy (8 questions).
  await expect(page.locator('.faq-item')).toHaveCount(8);

  const app = await page.goto('/app/heic-to-jpg/');
  expect(app?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});

test('heic-to-jpg worked example replays through the real controls', async ({ page }) => {
  await page.goto('/image-tools/heic-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(phoneSize);

  // Default quality 92 at full size: larger than the HEIC, metadata stripped.
  const full = await convertHeic(page);
  expect(full.length).toBe(1_548_491);
  const fullMeta = await sharp(full).metadata();
  expect(fullMeta).toMatchObject({ format: 'jpeg', width: 4032, height: 3024 });
  expect(fullMeta.exif).toBeFalsy();
  expect(fullMeta.icc).toBeFalsy();

  // Quality 75 keeps the dimensions and lands at the published byte count.
  await page.getByLabel(/JPG quality/).fill('75');
  const quality75 = await convertHeic(page);
  expect(quality75.length).toBe(551_943);
  await expect(sharp(quality75).metadata()).resolves.toMatchObject({ width: 4032, height: 3024 });

  // Width 2016 fits proportionally inside the box at 2016 × 1512.
  await page.getByLabel(/JPG quality/).fill('');
  await page.getByLabel(/^Width \(px\)$/).fill('2016');
  const fitted = await convertHeic(page);
  expect(fitted.length).toBe(413_959);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ width: 2016, height: 1512 });
});

test('published still pair is the fixture HEIC and the JPG this tool produces from it', async ({ page }) => {
  const heicBytes = await readFile(publishedHeic);
  const jpgBytes = await readFile(publishedJpg);
  expect(heicBytes.equals(await readFile(stillHeic))).toBe(true);
  expect(heicBytes.length).toBe(514);
  expect(jpgBytes.length).toBe(324);
  expect([...jpgBytes.slice(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  expect([...jpgBytes.slice(-2)]).toEqual([0xff, 0xd9]);
  const meta = await sharp(jpgBytes).metadata();
  expect(meta).toMatchObject({ format: 'jpeg', width: 48, height: 24, hasAlpha: false });
  expect(meta.exif).toBeFalsy();
  expect(meta.icc).toBeFalsy();
  const { data, info } = await sharp(jpgBytes).raw().toBuffer({ resolveWithObject: true });
  const px = (x: number, y: number) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
  expect(px(8, 12)).toEqual([219, 35, 35]);
  expect(px(40, 12)).toEqual([255, 255, 255]);

  // Replaying the fixture through the real controls reproduces the published JPG.
  await page.goto('/image-tools/heic-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(stillHeic);
  await page.getByRole('button', { name: 'Convert HEIC to JPG', exact: true }).click();
  const link = page.getByRole('link', { name: 'Download image still.jpg', exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('still.jpg');
  const produced = await readFile((await download.path())!);
  expect(produced.equals(jpgBytes)).toBe(true);
});

test('a HEVC sequence brand is refused with the still-only message and no download', async ({ page }) => {
  const sequence = Buffer.from(await readFile(stillHeic));
  sequence.write('avis', 8, 'ascii'); // major brand in the ftyp box read by the identifier
  await page.goto('/image-tools/heic-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sequence.heic',
    mimeType: 'image/heic',
    buffer: sequence,
  });
  await page.getByRole('button', { name: 'Convert HEIC to JPG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Choose a still PNG, AVIF or HEIC image. Image sequences in these formats are unsupported.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});
