import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 48 x 24 px opaque PNG (four flat patches on top; a black-to-gray-30 step, a
// rightward ramp, a downward ramp and a diagonal ramp below), made by
// .scratch/emboss-image-probe/probe.mjs. The processor (src/tools/suite/images-extras.ts, slug
// 'emboss-image') applies convolve() per RGB channel with kernel [-2, -1, 0, -1, 1, 1, 0, 1, 2],
// divisor 1 and offset 128, neighbour coordinates clamped to the edges, and never writes the alpha
// byte. Every weighted sum is an integer, so the Uint8ClampedArray store in the browser and in the
// Node probe coincide exactly (clamp only, no rounding boundary). The opaque PNG fixture decodes to
// exact integer pixels, so the quoted values below are asserted exactly, borders included. It is
// never served from the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/emboss-image/pattern.png', import.meta.url));

// Input pixels at every quoted coordinate: [x, y, rgba].
const POINTS: ReadonlyArray<readonly [number, number, readonly number[]]> = [
  [6, 6, [0, 0, 0, 255]],
  [18, 6, [100, 100, 100, 255]],
  [30, 6, [200, 120, 60, 255]],
  [42, 6, [0, 0, 255, 255]],
  [2, 18, [0, 0, 0, 255]],
  [5, 18, [0, 0, 0, 255]],
  [6, 18, [30, 30, 30, 255]],
  [9, 18, [30, 30, 30, 255]],
  [18, 18, [28, 28, 28, 255]],
  [30, 18, [56, 56, 56, 255]],
  [42, 18, [54, 54, 54, 255]],
  [0, 0, [0, 0, 0, 255]],
  [47, 0, [0, 0, 255, 255]],
  [0, 23, [0, 0, 0, 255]],
  [47, 23, [94, 94, 94, 255]],
  [30, 23, [96, 96, 96, 255]],
];

// Exact output pixels at the same coordinates (kernel sum 1: flat v -> clamp(v + 128);
// interior ramp v -> clamp(v + 6a + 6b + 128); borders clamp neighbour coordinates).
const EXPECTED: Record<string, readonly number[]> = {
  '6,6': [128, 128, 128, 255],
  '18,6': [228, 228, 228, 255],
  '30,6': [255, 248, 188, 255],
  '42,6': [128, 128, 255, 255],
  '2,18': [128, 128, 128, 255],
  '5,18': [218, 218, 218, 255],
  '6,18': [248, 248, 248, 255],
  '9,18': [158, 158, 158, 255],
  '18,18': [180, 180, 180, 255],
  '30,18': [232, 232, 232, 255],
  '42,18': [230, 230, 230, 255],
  '0,0': [128, 128, 128, 255],
  '47,0': [128, 128, 255, 255],
  '0,23': [128, 128, 128, 255],
  '47,23': [246, 246, 246, 255],
  '30,23': [248, 248, 248, 255],
};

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

async function applyEmboss(page: Page) {
  const filename = 'pattern-emboss.png';
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('emboss-image landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/emboss-image/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/emboss-image\/$/);
  await expect(page.getByRole('heading', { name: 'Emboss Image', level: 1 })).toBeVisible();

  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  for (const id of ['emboss-steps', 'worked-example', 'how-kernel-works', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Fixture matches the worked example: 48 x 24 px, opaque, exact inputs at the quoted points.
  const fixture = await readFile(fixturePng);
  expect(fixture.length).toBe(526);
  await expect(sharp(fixture).metadata()).resolves.toMatchObject({ format: 'png', width: 48, height: 24 });
  for (const [x, y, input] of POINTS) {
    expect(await pixel(fixture, x, y), `${x},${y}`).toEqual([...input]);
  }

  // Steps quote the real controls: the one file field with its accepted extensions, no
  // strength/angle/colour control, and the run action.
  const steps = page.locator('.emb-steps');
  await expect(steps).toContainText('Choose file(s)');
  await expect(steps).toContainText('.png');
  await expect(steps).toContainText('.heic');
  await expect(steps).toContainText('no strength, angle or colour control');
  await expect(steps).toContainText('Emboss Image');
  await expect(steps).toContainText('pattern-emboss.png');
  await expect(steps).toContainText('pattern-emboss.png (48 × 24).');

  // Worked example: exact flat, step and ramp outputs, plus the sum-to-1 consequence.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const value of [
    'rgb(128, 128, 128)',
    'rgb(228, 228, 228)',
    'rgb(255, 248, 188)',
    'rgb(128, 128, 255)',
    'rgb(218, 218, 218)',
    'rgb(248, 248, 248)',
    'rgb(158, 158, 158)',
    'rgb(180, 180, 180)',
    'rgb(232, 232, 232)',
    'rgb(230, 230, 230)',
  ]) {
    await expect(worked).toContainText(value);
  }
  await expect(worked).toContainText('sum to 1, not 0');
  await expect(worked).toContainText('flat channel of 127 or more clips to pure white');
  await expect(worked).toContainText('bright pair');

  // Kernel: per-channel convolution, divisor 1 plus offset 128, ramp rule, edge clamping, alpha.
  const kernel = page.locator('section[aria-labelledby="how-kernel-works"]');
  await expect(kernel).toContainText('No grayscale step');
  await expect(kernel).toContainText('divided by 1, plus 128');
  await expect(kernel).toContainText('Flat areas brighten by 128');
  await expect(kernel).toContainText('per pixel rightward');
  await expect(kernel).toContainText(/alpha byte as it was read/);
  await expect(kernel).toContainText('Borders repeat the edge pixel');

  // Hand arithmetic and border cases stay in closed details until opened.
  const technical = page.locator('details.emb-technical').first();
  await expect(technical).not.toHaveAttribute('open', '');
  await expect(technical.locator('> div')).toBeHidden();
  await technical.locator('summary').click();
  await expect(technical.locator('> div')).toBeVisible();
  await expect(technical).toContainText('-76 + 36 + 92 = 52');
  await expect(technical).toContainText('52 + 128 = 180');
  await expect(technical).toContainText('30 × (0 + 1 + 2) + 128 = 218');
  await expect(technical).toContainText('-261 + 97 + 282 = 118');
  await expect(technical).toContainText('118 + 128 = 246');

  // Limits live in closed detail until opened, with the 40-megapixel cap and verbatim messages.
  const limits = page.locator('section[aria-labelledby="limits-and-output"]');
  const limitDetails = limits.locator('details.emb-technical');
  await expect(limitDetails).not.toHaveAttribute('open', '');
  await expect(limitDetails.locator('> div')).toBeHidden();
  await limitDetails.locator('summary').click();
  await expect(limitDetails.locator('> div')).toBeVisible();
  await expect(limitDetails).toContainText('40,000,000');
  await expect(limitDetails).toContainText('39,992,976');
  await expect(limitDetails).toContainText('40,005,625');
  await expect(limitDetails).toContainText('Image exceeds the 40-megapixel browser canvas limit.');
  await expect(limitDetails).toContainText('pattern-emboss.png');
  await expect(limitDetails).toContainText('pattern-emboss.png (48 × 24).');
  await expect(limitDetails).toContainText('Choose an image first.');
  await expect(limitDetails).toContainText('Canvas 2D context is unavailable.');
  await expect(limitDetails).toContainText('Could not encode image.');
  await expect(limitDetails).toContainText('no options object to the bitmap decoder');

  // Visible FAQs and structured data align 1:1 when the tool ships FAQs; otherwise neither is present.
  const faqCount = await page.locator('.faq-item').count();
  const jsonLdText = await page.locator('script[type="application/ld+json"]').textContent();
  if (jsonLdText) {
    const jsonLd = JSON.parse(jsonLdText);
    const graph = jsonLd['@graph'] ?? [jsonLd];
    const faqNode = graph.find((node: { '@type': string }) => node['@type'] === 'FAQPage');
    if (faqCount > 0) {
      expect(faqNode).toBeTruthy();
      expect(faqNode.mainEntity).toHaveLength(faqCount);
      expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
        await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
      );
      expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
        await page.locator('.faq-answer p').allTextContents(),
      );
    } else {
      expect(faqNode).toBeUndefined();
    }
  }

  expect(uploads).toEqual([]);
});

test('emboss-image fixture runs through the real controls: exact pixels including borders', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/emboss-image/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  const out = await applyEmboss(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('pattern-emboss.png (48 × 24).');
  await expect(sharp(out).metadata()).resolves.toMatchObject({ format: 'png', width: 48, height: 24 });
  for (const [x, y] of POINTS) {
    expect(await pixel(out, x, y), `${x},${y}`).toEqual([...EXPECTED[`${x},${y}`]]);
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('emboss-image refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not embossed.
  await page.goto('/image-tools/emboss-image/');
  await page.locator('input[type=file]').setInputFiles({ name: 'pattern.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/emboss-image/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/emboss-image/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image first.');
});

test('emboss-image landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/emboss-image/');
    await expectPublicGuide(page);
    await expect(page.locator('.emb-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for emboss-image stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/emboss-image/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.emb-section')).toHaveCount(0);
});
