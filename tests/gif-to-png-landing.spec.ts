import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published example: a generated 240 × 120 px, 3-frame GIF (red/green/blue rings, 500 ms apart).
// The stills in the landing strip are its displayed frames; three-frame.png beside the strip is
// the file this tool downloaded from it (asserted byte-for-byte below).
const exampleGif = fileURLToPath(new URL('../public/examples/gif-to-png/three-frame.gif', import.meta.url));
const examplePng = fileURLToPath(new URL('../public/examples/gif-to-png/three-frame.png', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function convert(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert GIF to PNG', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('gif-to-png landing shows the frame strip, steps, requirements and recovery, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/gif-to-png/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/gif-to-png\/$/);
  await expect(page.getByRole('heading', { name: 'Convert GIF to PNG', level: 1 })).toBeVisible();

  // Section shell: sticky jump nav, section headings focusable, back-to-tool links.
  for (const id of ['which-frame', 'convert-steps', 'file-requirements', 'keep-animation', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Still strip: three PNG frames in playback order, frame 1 called out, nothing animated.
  const strip = page.locator('.gt-strip');
  await expect(strip.locator('img')).toHaveCount(3);
  for (const src of await strip.locator('img').evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')))) {
    expect(src).toMatch(/frame-[123]\.png$/);
  }
  await expect(strip).toContainText('Frame 1 → PNG');
  await expect(strip).toContainText('Frame 2');
  await expect(strip).toContainText('Frame 3');
  await expect(page.locator('.gt-output')).toContainText('three-frame.png');
  await expect(page.locator('.gt-output')).toContainText('240 × 120 px');
  await expect(page.locator('a[href="/examples/gif-to-png/three-frame.gif"]')).toBeVisible();

  // The published PNG beside the strip really is frame 1 of the published GIF.
  const published = await readFile(examplePng);
  expect(published.length).toBe(321);
  await expect(sharp(published).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 120, hasAlpha: true });
  expect(await pixel(published, 0, 0)).toEqual([0, 0, 0, 0]); // transparent corner kept
  expect(await pixel(published, 48, 40)).toEqual([224, 49, 49, 255]); // frame 1 red ring
  expect((await pixel(published, 120, 40))[3]).toBe(0); // frame 2 green ring absent
  expect((await pixel(published, 192, 40))[3]).toBe(0); // frame 3 blue ring absent

  // Steps quote the real controls; requirements carry the verified caps; recovery names the limits.
  const steps = page.locator('.gt-steps');
  await expect(steps).toContainText('Choose GIF');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('120 × 60 px');
  await expect(steps).toContainText('Convert GIF to PNG');
  const requirements = page.locator('.gt-rows').first();
  await expect(requirements).toContainText('16 MB');
  await expect(requirements).toContainText('4,096 px');
  await expect(requirements).toContainText('12.5 megapixels');
  await expect(requirements).toContainText('48 frames');
  await expect(requirements).toContainText('12 million pixels');
  await expect(page.locator('section[aria-labelledby="keep-animation"]')).toContainText('GIF to WebP');
  await expect(page.locator('a[href="/image-tools/gif-to-webp/"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="keep-animation"]')).toContainText('frame you want plays first');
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

test('gif-to-png worked example replays through the real controls: first frame only, proportional width fit, published limits', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/gif-to-png/');
  await page.locator('input[type=file]').setInputFiles(exampleGif);

  // Full size: byte-for-byte the PNG published beside the strip in the landing.
  const full = await convert(page, 'three-frame.png');
  expect(full.equals(await readFile(examplePng))).toBe(true);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 120 });
  expect((await pixel(full, 120, 40))[3]).toBe(0);

  // Width only: fits proportionally to 120 × 60 px.
  await page.getByLabel(/Width/).fill('120');
  const fitted = await convert(page, 'three-frame.png');
  expect(fitted.length).toBe(1387);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'png', width: 120, height: 60 });
  expect(await pixel(fitted, 0, 0)).toEqual([0, 0, 0, 0]);

  // A GIF over the 4,096 px canvas cap is refused with the published message.
  await page.goto('/image-tools/gif-to-png/');
  const wide = await sharp({ create: { width: 4097, height: 4, channels: 3, background: 'white' } }).gif().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.gif', mimeType: 'image/gif', buffer: wide });
  await page.getByRole('button', { name: 'Convert GIF to PNG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/exceeds the dimension or frame limits\. Try a smaller image or a shorter animation\./);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  // A non-GIF named .gif is refused as unreadable, not converted.
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.gif', mimeType: 'image/gif', buffer: Buffer.from('not a gif') });
  await page.getByRole('button', { name: 'Convert GIF to PNG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('gif-to-png landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/gif-to-png/');
    await expect(page.locator('.gt-strip')).toBeVisible();
    await expect(page.locator('.gt-output')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for gif-to-png stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/gif-to-png/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gt-strip')).toHaveCount(0);
});
