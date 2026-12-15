import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 300 x 60 px PNG with five opaque 60 px blocks (red, green, blue, yellow, grey 128),
// made by .scratch/image-color-blindness-probe/probe.mjs, which applies the CB_MATRICES from
// src/tools/suite/images-extras.ts verbatim through a Uint8ClampedArray (the same assignment the
// browser processor makes, ties-to-even included). It is never served from the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/image-color-blindness/swatches.png', import.meta.url));

const CENTRES = [
  { name: 'red', x: 30, y: 30, input: [255, 0, 0, 255] },
  { name: 'green', x: 90, y: 30, input: [0, 255, 0, 255] },
  { name: 'blue', x: 150, y: 30, input: [0, 0, 255, 255] },
  { name: 'yellow', x: 210, y: 30, input: [255, 255, 0, 255] },
  { name: 'grey', x: 270, y: 30, input: [128, 128, 128, 255] },
] as const;

// Exact simulated centre pixels per type, from the probe (code matrices, verbatim).
const EXPECTED: Record<string, readonly (readonly number[])[]> = {
  protanopia: [[145, 142, 0, 255], [110, 113, 62, 255], [0, 0, 193, 255], [255, 255, 62, 255], [128, 128, 128, 255]],
  deuteranopia: [[159, 178, 0, 255], [96, 76, 76, 255], [0, 0, 178, 255], [255, 255, 76, 255], [128, 128, 128, 255]],
  tritanopia: [[242, 0, 0, 255], [13, 110, 121, 255], [0, 145, 134, 255], [255, 110, 121, 255], [128, 128, 128, 255]],
  achromatopsia: [[76, 76, 76, 255], [150, 150, 150, 255], [29, 29, 29, 255], [226, 226, 226, 255], [128, 128, 128, 255]],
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

test('image-color-blindness landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/image-color-blindness/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/image-color-blindness\/$/);
  await expect(page.getByRole('heading', { name: 'Image Color Blindness', level: 1 })).toBeVisible();

  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  for (const id of ['chart-steps', 'worked-example', 'reading-the-simulation', 'limits-output', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Fixture matches the worked example: 300 x 60 px, five opaque blocks at the quoted centres.
  const fixture = await readFile(fixturePng);
  await expect(sharp(fixture).metadata()).resolves.toMatchObject({ format: 'png', width: 300, height: 60 });
  for (const { x, y, input } of CENTRES) {
    expect(await pixel(fixture, x, y)).toEqual(input);
  }

  // Steps quote the real controls: the Choose file(s) label/Choose file button, the Type select
  // starting at deuteranopia, and the Image Color Blindness run action.
  const steps = page.locator('section[aria-labelledby="chart-steps"]');
  await expect(steps.locator('.icb-steps')).toContainText('Choose file(s)');
  await expect(steps.locator('.icb-steps')).toContainText('Choose file');
  await expect(steps.locator('.icb-steps')).toContainText('Or drop a file here');
  await expect(steps.locator('.icb-steps')).toContainText('Type');
  await expect(steps.locator('.icb-steps')).toContainText('deuteranopia');
  await expect(steps.locator('.icb-steps')).toContainText('protanopia');
  await expect(steps.locator('.icb-steps')).toContainText('achromatopsia');
  await expect(steps.locator('.icb-steps')).toContainText('Image Color Blindness');
  await expect(steps.locator('.icb-steps')).toContainText('swatches-deuteranopia.png');
  await expect(steps.locator('.icb-steps')).toContainText('300 × 60');
  await expect(steps.locator('.icb-steps')).toContainText('no color-picker or palette field');

  // Worked example: exact simulated values per type, grey unchanged everywhere.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const value of [
    'rgb(145, 142, 0)',
    'rgb(159, 178, 0)',
    'rgb(96, 76, 76)',
    'rgb(0, 145, 134)',
    'rgb(255, 110, 121)',
    'rgb(255, 255, 62)',
    'rgb(255, 255, 76)',
    'rgb(226, 226, 226)',
    'rgb(128, 128, 128)',
  ]) {
    await expect(worked).toContainText(value);
  }
  await expect(worked).toContainText('each matrix row sums to 1');

  // Reading the simulation: precise pair outcomes (hue opposition collapses, values not identical).
  const reading = page.locator('section[aria-labelledby="reading-the-simulation"]');
  await expect(reading).toContainText('rgb(159, 178, 0)');
  await expect(reading).toContainText('rgb(96, 76, 76)');
  await expect(reading).toContainText('0.7 × 255 = 178.5');
  await expect(reading).toContainText('stored as 178');
  await expect(reading).toContainText('rgb(0, 145, 134)');
  await expect(reading).toContainText('rgb(255, 110, 121)');
  await expect(reading).toContainText('0.299R + 0.587G + 0.114B');
  await expect(reading).toContainText('rgb(150, 150, 150)');
  await expect(reading).toContainText('no severity slider');
  await expect(reading).toContainText('does not test or diagnose');

  // Limits stay in closed details until opened, with the verified cap, alpha and matrix facts.
  const limits = page.locator('section[aria-labelledby="limits-output"]');
  const limitDetails = limits.locator('details.icb-technical');
  await expect(limitDetails).not.toHaveAttribute('open', '');
  await expect(limitDetails.locator('> div')).toBeHidden();
  await limitDetails.locator('summary').click();
  await expect(limitDetails.locator('> div')).toBeVisible();
  await expect(limitDetails).toContainText('40,000,000');
  await expect(limitDetails).toContainText('39,992,976');
  await expect(limitDetails).toContainText('40,005,625');
  await expect(limitDetails).toContainText('per-pixel');
  await expect(limitDetails).toContainText('alpha 128');
  await expect(limits).toContainText('swatches-tritanopia.png');
  await expect(limitDetails).toContainText('0.567, 0.433, 0');
  await expect(limitDetails).toContainText('0.625, 0.375, 0');
  await expect(limitDetails).toContainText('0.95, 0.05, 0');
  await expect(limitDetails).toContainText('0.299, 0.587, 0.114');
  await expect(limitDetails).toContainText(/falls back to the\s*deuteranopia matrix/);
  await expect(limitDetails.locator('a[href="/image-tools/color-blindness-simulator/"]')).toBeVisible();

  // Failure detail stays in closed details until opened, with the processor's verbatim messages.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Image exceeds the 40-megapixel browser canvas limit.');
  const failureDetails = failures.locator('details.icb-technical');
  await expect(failureDetails).not.toHaveAttribute('open', '');
  await expect(failureDetails.locator('> div')).toBeHidden();
  await failureDetails.locator('summary').click();
  await expect(failureDetails.locator('> div')).toBeVisible();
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

test('image-color-blindness fixture runs through the real controls: exact simulated pixels per type', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/image-color-blindness/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  const typeSelect = page.getByRole('combobox', { name: 'Type', exact: true });
  await expect(typeSelect).toHaveValue('deuteranopia');

  // Default run: Type starts at deuteranopia, so no select is touched for the first download.
  for (const type of ['deuteranopia', 'protanopia', 'tritanopia', 'achromatopsia']) {
    if (type !== 'deuteranopia') {
      await typeSelect.selectOption(type);
    }
    const out = await simulate(page, type);
    await expect(page.locator('[data-wb-meta]')).toContainText(`swatches-${type}.png (300 × 60).`);
    await expect(sharp(out).metadata()).resolves.toMatchObject({ format: 'png', width: 300, height: 60 });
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
test('image-color-blindness refuses a bad file and an over-cap image, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not simulated.
  await page.goto('/image-tools/image-color-blindness/');
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/image-color-blindness/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('image-color-blindness landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/image-color-blindness/');
    await expectPublicGuide(page);
    await expect(page.locator('section[aria-labelledby="chart-steps"] .icb-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for image-color-blindness stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/image-color-blindness/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.icb-section')).toHaveCount(0);
});
