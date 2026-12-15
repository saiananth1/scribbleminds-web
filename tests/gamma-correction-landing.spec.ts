import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 300 x 60 px PNG with five opaque 60 px blocks (black, gray 64, gray 128,
// rust rgb(200,120,60), white), made by .scratch/gamma-correction-probe/probe.mjs.
// The processor (src/tools/suite/images-extras.ts, slug 'gamma-correction') clamps gamma to
// 0.1..4 (default 1.4), builds lut[i] = Math.round(255 * (i / 255) ** (1 / gamma)) in a
// Uint8ClampedArray, and replaces only the red, green and blue bytes with lut[byte].
// That arithmetic is plain JS evaluated the same way in the browser and in the Node probe, and
// the opaque PNG fixture decodes to exact integer pixels, so the centre values below are
// asserted exactly for both gamma values. The closest pre-rounding channel to a .5 boundary is
// gray 128 at gamma 2.2 (186.415, 0.085 away); a correctly-rounded IEEE double evaluation of
// the same expression lands on the same side of it. It is never served from the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/gamma-correction/swatches.png', import.meta.url));

const CENTRES = [
  { name: 'black', x: 30, y: 30, input: [0, 0, 0, 255] },
  { name: 'gray64', x: 90, y: 30, input: [64, 64, 64, 255] },
  { name: 'gray128', x: 150, y: 30, input: [128, 128, 128, 255] },
  { name: 'rust', x: 210, y: 30, input: [200, 120, 60, 255] },
  { name: 'white', x: 270, y: 30, input: [255, 255, 255, 255] },
] as const;

// Exact centre pixels at the starting Gamma (1.4), from the probe.
const AT_DEFAULT: Record<string, readonly number[]> = {
  black: [0, 0, 0, 255],
  gray64: [95, 95, 95, 255],
  gray128: [156, 156, 156, 255],
  rust: [214, 149, 91, 255],
  white: [255, 255, 255, 255],
};

// Exact centre pixels at Gamma 2.2, from the probe.
const AT_CUSTOM: Record<string, readonly number[]> = {
  black: [0, 0, 0, 255],
  gray64: [136, 136, 136, 255],
  gray128: [186, 186, 186, 255],
  rust: [228, 181, 132, 255],
  white: [255, 255, 255, 255],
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

async function applyGamma(page: Page) {
  const filename = 'swatches-gamma.png';
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('gamma-correction landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/gamma-correction/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/gamma-correction\/$/);
  await expect(page.getByRole('heading', { name: 'Gamma Correction', level: 1 })).toBeVisible();

  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  for (const id of ['gamma-steps', 'worked-example', 'how-lut-works', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Fixture matches the worked example: 300 x 60 px, five opaque blocks at the quoted centres.
  const fixture = await readFile(fixturePng);
  expect(fixture.length).toBe(644);
  await expect(sharp(fixture).metadata()).resolves.toMatchObject({ format: 'png', width: 300, height: 60 });
  for (const { x, y, input } of CENTRES) {
    expect(await pixel(fixture, x, y)).toEqual(input);
  }

  // Steps quote the real controls: one file field, the typed Gamma number starting at 1.4, and
  // the run action with its output name and result line.
  const steps = page.locator('.gam-steps');
  await expect(steps).toContainText('Choose file(s)');
  await expect(steps).toContainText('.png');
  await expect(steps).toContainText('.tga');
  await expect(steps).toContainText('Gamma');
  await expect(steps).toContainText('1.4');
  await expect(steps).toContainText('typed number, not a slider');
  await expect(steps).toContainText('no brightness offset');
  await expect(steps).toContainText('Gamma Correction');
  await expect(steps).toContainText('swatches-gamma.png');
  await expect(steps).toContainText('swatches-gamma.png (300 × 60).');

  // Worked example: exact output values at Gamma 1.4, plus the quoted 2.2 and 0.5 runs.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const value of [
    'rgb(0, 0, 0)',
    'rgb(95, 95, 95)',
    'rgb(156, 156, 156)',
    'rgb(214, 149, 91)',
    'rgb(255, 255, 255)',
    'rgb(136, 136, 136)',
    'rgb(186, 186, 186)',
    'rgb(228, 181, 132)',
    'rgb(64, 64, 64)',
  ]) {
    await expect(worked).toContainText(value);
  }
  await expect(worked).toContainText('Black and white do not move');

  // Mapping: the coded LUT formula, the reciprocal exponent direction, and the anchored ends.
  const mapping = page.locator('section[aria-labelledby="how-lut-works"]');
  await expect(mapping).toContainText('lut[i] = Math.round(255 * (i / 255) ** (1 / gamma))');
  await expect(mapping).toContainText('Uint8ClampedArray');
  await expect(mapping).toContainText('higher Gamma is lighter');
  await expect(mapping).toContainText('identity');
  await expect(mapping).toContainText('never goes through the table');
  await expect(mapping).toContainText('alpha byte as it was read');

  // The hand-worked arithmetic and clamp detail stay in closed details until opened.
  const technical = page.locator('details.gam-technical').first();
  await expect(technical).not.toHaveAttribute('open', '');
  await expect(technical.locator('> div')).toBeHidden();
  await technical.locator('summary').click();
  await expect(technical.locator('> div')).toBeVisible();
  await expect(technical).toContainText('155.859');
  await expect(technical).toContainText('186.415');
  await expect(technical).toContainText('64.251');
  await expect(technical).toContainText('clamped in code to the range 0.1 to 4');
  await expect(technical).toContainText('not finite');
  await expect(technical).toContainText('collapses to 0');
  await expect(technical).toContainText('rises to 215');

  // Limits live in closed detail until opened, with the 40-megapixel cap and verbatim messages.
  const limits = page.locator('section[aria-labelledby="limits-and-output"]');
  const limitDetails = limits.locator('details.gam-technical');
  await expect(limitDetails).not.toHaveAttribute('open', '');
  await expect(limitDetails.locator('> div')).toBeHidden();
  await limitDetails.locator('summary').click();
  await expect(limitDetails.locator('> div')).toBeVisible();
  await expect(limitDetails).toContainText('40,000,000');
  await expect(limitDetails).toContainText('39,992,976');
  await expect(limitDetails).toContainText('40,005,625');
  await expect(limitDetails).toContainText('Image exceeds the 40-megapixel browser canvas limit.');
  await expect(limitDetails).toContainText('swatches-gamma.png');
  await expect(limitDetails).toContainText('swatches-gamma.png (300 × 60).');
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

test('gamma-correction fixture runs through the real controls: exact pixels at default and at gamma 2.2', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/gamma-correction/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  // Choosing the file opens the workspace stage, revealing the secondary Gamma field that is
  // hidden on the landing stage; the first run below is at its starting value.
  const gamma = page.locator('[name="gamma"]');
  await expect(gamma).toBeVisible();
  await expect(gamma).toHaveValue('1.4');

  // Default run: no control is touched, so Gamma 1.4 applies.
  const atDefault = await applyGamma(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('swatches-gamma.png (300 × 60).');
  await expect(sharp(atDefault).metadata()).resolves.toMatchObject({ format: 'png', width: 300, height: 60 });
  for (const centre of CENTRES) {
    expect(await pixel(atDefault, centre.x, centre.y), centre.name).toEqual([...AT_DEFAULT[centre.name]]);
  }

  // Custom run: set Gamma to 2.2 now that the stage is open, then run again.
  await gamma.fill('2.2');
  await expect(gamma).toHaveValue('2.2');

  const atCustom = await applyGamma(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('swatches-gamma.png (300 × 60).');
  await expect(sharp(atCustom).metadata()).resolves.toMatchObject({ format: 'png', width: 300, height: 60 });
  for (const centre of CENTRES) {
    expect(await pixel(atCustom, centre.x, centre.y), centre.name).toEqual([...AT_CUSTOM[centre.name]]);
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('gamma-correction refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not corrected.
  await page.goto('/image-tools/gamma-correction/');
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/gamma-correction/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/gamma-correction/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image first.');
});

test('gamma-correction landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/gamma-correction/');
    await expectPublicGuide(page);
    await expect(page.locator('.gam-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for gamma-correction stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/gamma-correction/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gam-section')).toHaveCount(0);
});
