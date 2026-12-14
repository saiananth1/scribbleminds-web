import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published example: the 120 × 80 px scene.png fixture, before and after
// Brightness 10 / Contrast 10 / Saturation (%) 0 (probe-generated, see
// .scratch/photo-editor-probe/probe.mjs — same ImageMagick calls as the processor).
const exampleBefore = fileURLToPath(new URL('../public/examples/photo-editor/scene.png', import.meta.url));
const exampleAfter = fileURLToPath(new URL('../public/examples/photo-editor/scene-photo.png', import.meta.url));
const fixture = fileURLToPath(new URL('./fixtures/image-tools/scene.png', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function meanRGB(buffer: Buffer) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
  return sum / (info.width * info.height * 3);
}

async function edit(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Edit photo', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('photo-editor landing shows the worked example, controls, steps and limits, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/photo-editor/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/photo-editor\/$/);
  await expect(page.getByRole('heading', { name: 'Edit photo', level: 1 })).toBeVisible();

  // Section shell: sticky jump nav, section headings focusable, back-to-tool links.
  for (const id of ['worked-example', 'controls', 'edit-steps', 'limits-output', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Worked example: before/after pair with the measured numbers from the probe.
  const pair = page.locator('.pe-pair');
  await expect(pair.locator('img')).toHaveCount(2);
  await expect(pair).toContainText('scene-photo.png');
  await expect(pair).toContainText('181.76');
  await expect(pair).toContainText('199.75');
  await expect(page.locator('a.pe-download[href="/examples/photo-editor/scene.png"]')).toBeVisible();
  await expect(page.locator('.pe-facts')).toContainText('[142, 142, 142]');

  // The published assets really are the fixture before and after the quoted edit.
  const before = await readFile(exampleBefore);
  const after = await readFile(exampleAfter);
  expect(before.length).toBe(146);
  expect(after.length).toBe(205);
  await expect(sharp(before).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });
  await expect(sharp(after).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });
  expect(await pixel(before, 50, 35)).toEqual([207, 23, 23, 255]);
  expect(await pixel(after, 50, 35)).toEqual([142, 142, 142, 255]);
  expect(await pixel(after, 10, 10)).toEqual([255, 255, 255, 255]);
  expect(Math.abs((await meanRGB(before)) - 181.76)).toBeLessThan(0.05);
  expect(Math.abs((await meanRGB(after)) - 199.75)).toBeLessThan(0.05);

  // Controls quote the real fields and ranges; limits carry the verified caps.
  const controls = page.locator('section[aria-labelledby="controls"]');
  await expect(controls).toContainText('Brightness');
  await expect(controls).toContainText('Contrast');
  await expect(controls).toContainText('Saturation (%)');
  await expect(controls).toContainText('Caption text');
  await expect(controls).toContainText('Text placement');
  await expect(controls).toContainText('Text color');
  await expect(controls).toContainText('Text size (%)');
  await expect(controls).toContainText('Crop Image');
  const steps = page.locator('.pe-steps');
  await expect(steps).toContainText('Edit photo');
  await expect(steps).toContainText('name-photo.png');
  const limits = page.locator('section[aria-labelledby="limits-output"]');
  await expect(limits).toContainText('16 MiB');
  await expect(limits).toContainText('4,096 px');
  await expect(limits).toContainText('12.5 megapixels');
  await expect(limits).toContainText('48 frames');
  await expect(limits).toContainText('12 million pixels');
  await expect(limits).toContainText('first displayed frame');
  await expect(limits).toContainText('your-file-photo.png');
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('exceeds the dimension or frame limits');

  // Visible FAQs and structured data align 1:1.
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

test('photo-editor worked example replays through the real controls: same dimensions, greyscale pixels, brighter mean', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const original = await readFile(fixture);
  await page.goto('/image-tools/photo-editor/');
  await page.locator('input[type=file]').setInputFiles(fixture);
  await page.getByRole('spinbutton', { name: 'Brightness' }).fill('10');
  await page.getByRole('spinbutton', { name: 'Contrast' }).fill('10');
  await page.getByRole('spinbutton', { name: 'Saturation (%)' }).fill('0');

  const edited = await edit(page, 'scene-photo.png');
  await expect(sharp(edited).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 80 });

  // Saturation 0: the red centre pixel loses its colour, channels equal.
  const centre = await pixel(edited, 50, 35);
  expect(centre[0]).toBe(centre[1]);
  expect(centre[0]).toBe(centre[2]);
  expect(centre[3]).toBe(255);
  expect(centre).not.toEqual(await pixel(original, 50, 35));
  expect(centre[0]).toBeGreaterThan(120);
  expect(centre[0]).toBeLessThan(160);

  // Brightness/contrast lift the whole picture and clip the palest pixel to white.
  expect(await pixel(edited, 10, 10)).toEqual([255, 255, 255, 255]);
  expect((await meanRGB(edited))).toBeGreaterThan((await meanRGB(original)) + 10);
  expect(Math.abs((await meanRGB(edited)) - (await meanRGB(await readFile(exampleAfter))))).toBeLessThan(1);

  // Preview of the finished image is shown after editing.
  await expect(page.getByRole('img', { name: 'Preview of the finished image' })).toBeVisible();

  // An image over the 4,096 px cap is refused with the published message.
  await page.goto('/image-tools/photo-editor/');
  const wide = await sharp({ create: { width: 4097, height: 4, channels: 3, background: 'white' } }).png().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.png', mimeType: 'image/png', buffer: wide });
  await page.getByRole('button', { name: 'Edit photo', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/exceeds the dimension or frame limits\. Try a smaller image or a shorter animation\./);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  expect(uploads).toEqual([]);
});

test('photo-editor landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/photo-editor/');
    await expect(page.locator('.pe-pair')).toBeVisible();
    await expect(page.locator('.pe-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for photo-editor stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/photo-editor/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pe-pair')).toBeHidden();
});
