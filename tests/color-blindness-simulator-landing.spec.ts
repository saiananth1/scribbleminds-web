import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 240 x 60 px PNG with four opaque 60 px blocks (red, green, blue, gray 128),
// made by .scratch/color-blindness-simulator-probe/probe.mjs, which applies the CB_MATRICES from
// src/tools/suite/images-extras.ts verbatim through a Uint8ClampedArray (the same assignment the
// browser processor makes, ties-to-even included). It is never served from the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/color-blindness-simulator/swatches.png', import.meta.url));

const CENTRES = [
  { name: 'red', x: 30, y: 30, input: [255, 0, 0, 255] },
  { name: 'green', x: 90, y: 30, input: [0, 255, 0, 255] },
  { name: 'blue', x: 150, y: 30, input: [0, 0, 255, 255] },
  { name: 'gray', x: 210, y: 30, input: [128, 128, 128, 255] },
] as const;

// Exact simulated centre pixels per type, from the probe (code matrices, verbatim).
const EXPECTED: Record<string, readonly (readonly number[])[]> = {
  protanopia: [[145, 142, 0, 255], [110, 113, 62, 255], [0, 0, 193, 255], [128, 128, 128, 255]],
  deuteranopia: [[159, 178, 0, 255], [96, 76, 76, 255], [0, 0, 178, 255], [128, 128, 128, 255]],
  tritanopia: [[242, 0, 0, 255], [13, 110, 121, 255], [0, 145, 134, 255], [128, 128, 128, 255]],
  achromatopsia: [[76, 76, 76, 255], [150, 150, 150, 255], [29, 29, 29, 255], [128, 128, 128, 255]],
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

async function simulate(page: Page, type: string) {
  const filename = `swatches-${type}.png`;
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('color-blindness-simulator landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/color-blindness-simulator/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/color-blindness-simulator\/$/);
  await expect(page.getByRole('heading', { name: 'Color Blindness Simulator', level: 1 })).toBeVisible();

  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  for (const id of ['simulate-steps', 'worked-example', 'four-types', 'limits-output', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Fixture matches the worked example: 240 x 60 px, four opaque blocks at the quoted centres.
  const fixture = await readFile(fixturePng);
  expect(fixture.length).toBe(560);
  await expect(sharp(fixture).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 60 });
  for (const { x, y, input } of CENTRES) {
    expect(await pixel(fixture, x, y)).toEqual(input);
  }

  // Steps quote the real controls: one file field, the Type select starting at deuteranopia, the run action.
  const steps = page.locator('.cb-steps');
  await expect(steps).toContainText('Choose file(s)');
  await expect(steps).toContainText('Type');
  await expect(steps).toContainText('deuteranopia');
  await expect(steps).toContainText('protanopia');
  await expect(steps).toContainText('achromatopsia');
  await expect(steps).toContainText('Color Blindness Simulator');
  await expect(steps).toContainText('swatches-deuteranopia.png');
  await expect(steps).toContainText('no colour-picker or palette field');

  // Worked example: exact simulated values per type, gray unchanged everywhere.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const value of ['rgb(145, 142, 0)', 'rgb(159, 178, 0)', 'rgb(96, 76, 76)', 'rgb(13, 110, 121)', 'rgb(0, 145, 134)', 'rgb(150, 150, 150)', 'rgb(29, 29, 29)']) {
    await expect(worked).toContainText(value);
  }
  await expect(worked).toContainText('each matrix row sums to 1');

  // Type-by-type truths and the approximation honesty line.
  const types = page.locator('section[aria-labelledby="four-types"]');
  await expect(types).toContainText('0.7 × 255 = 178.5');
  await expect(types).toContainText('stored as 178');
  await expect(types).toContainText('does not test or diagnose');
  await expect(types).toContainText('no severity slider');
  // The word "approximation" lives in the intro paragraph of the steps section.
  await expect(page.locator('section[aria-labelledby="simulate-steps"]')).toContainText('approximation');

  // Matrices stay in closed details until opened.
  const matrices = page.locator('details.cb-technical').first();
  await expect(matrices).not.toHaveAttribute('open', '');
  await expect(matrices.locator('> div')).toBeHidden();
  await matrices.locator('summary').click();
  await expect(matrices.locator('> div')).toBeVisible();
  await expect(matrices).toContainText('0.567, 0.433, 0');
  await expect(matrices).toContainText('0.625, 0.375, 0');
  await expect(matrices).toContainText('0.95, 0.05, 0');
  await expect(matrices).toContainText('0.299, 0.587, 0.114');
  // Extracted text concatenates "the" with the following <code> element.
  await expect(matrices).toContainText(/falls back to the\s*deuteranopia matrix/);

  // Limits carry the verified 40-megapixel cap and output naming.
  const limits = page.locator('section[aria-labelledby="limits-output"]');
  await expect(limits).toContainText('40,000,000');
  await expect(limits).toContainText('39,992,976');
  await expect(limits).toContainText('40,005,625');
  await expect(limits).toContainText('swatches-tritanopia.png');
  await expect(limits.locator('a[href="/image-tools/image-color-blindness/"]')).toBeVisible();

  // Failure detail stays in closed details until opened, with the processor's verbatim messages.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Image exceeds the 40-megapixel browser canvas limit.');
  const failureDetails = failures.locator('details.cb-technical');
  await expect(failureDetails).not.toHaveAttribute('open', '');
  await failureDetails.locator('summary').click();
  await expect(failureDetails).toContainText('Choose an image first.');
  await expect(failureDetails).toContainText('Canvas 2D context is unavailable.');
  await expect(failureDetails).toContainText('Could not encode image.');

  // This suite tool ships no marketing FAQs: no visible items and no FAQPage structured data.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLdText = await page.locator('script[type="application/ld+json"]').textContent();
  if (jsonLdText) {
    const jsonLd = JSON.parse(jsonLdText);
    const graph = jsonLd['@graph'] ?? [jsonLd];
    expect(graph.find((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBeUndefined();
  }

  expect(uploads).toEqual([]);
});

test('color-blindness-simulator fixture runs through the real controls: exact simulated pixels per type', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/color-blindness-simulator/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  // Default run: Type starts at deuteranopia, so no select is touched for the first download.
  for (const type of ['deuteranopia', 'protanopia', 'tritanopia', 'achromatopsia']) {
    if (type !== 'deuteranopia') {
      await page.locator('[name="type"]').selectOption(type);
    }
    const out = await simulate(page, type);
    await expect(page.locator('[data-wb-meta]')).toContainText(`swatches-${type}.png (240 × 60).`);
    await expect(sharp(out).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 60 });
    const expected = EXPECTED[type];
    for (let i = 0; i < CENTRES.length; i++) {
      expect(await pixel(out, CENTRES[i].x, CENTRES[i].y)).toEqual([...expected[i]]);
    }
  }
});

// Documented in the landing but not exercised here: "Choose an image first." (the run cannot start
// without a chosen file through these controls), "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The two refusals below are
// reachable end-to-end.
test('color-blindness-simulator refuses a bad file and an over-cap image, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not simulated.
  await page.goto('/image-tools/color-blindness-simulator/');
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/color-blindness-simulator/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('color-blindness-simulator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/color-blindness-simulator/');
    await expectPublicGuide(page);
    await expect(page.locator('.cb-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for color-blindness-simulator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/color-blindness-simulator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cb-section')).toHaveCount(0);
});
