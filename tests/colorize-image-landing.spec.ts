import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 360 x 60 px PNG with six opaque 60 px blocks (red, green, blue, gray 128,
// black, white), made by .scratch/colorize-image-probe/probe.mjs. The processor
// (src/tools/suite/images-extras.ts, slug 'colorize-image') has no per-pixel JS loop: it draws the
// bitmap, then fills the canvas with the tint under globalCompositeOperation 'color' and
// globalAlpha = strength/100. The probe applies the W3C 'color' blend
// B(Cb, Cs) = SetLum(Cs, Lum(Cb)), Lum = 0.3R + 0.59G + 0.11B, then the Strength alpha mix, to the
// known pixels through sharp raw buffers. It is never served from the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/colorize-image/swatches.png', import.meta.url));

const CENTRES = [
  { name: 'red', x: 30, y: 30, input: [255, 0, 0, 255] },
  { name: 'green', x: 90, y: 30, input: [0, 255, 0, 255] },
  { name: 'blue', x: 150, y: 30, input: [0, 0, 255, 255] },
  { name: 'gray', x: 210, y: 30, input: [128, 128, 128, 255] },
  { name: 'black', x: 270, y: 30, input: [0, 0, 0, 255] },
  { name: 'white', x: 330, y: 30, input: [255, 255, 255, 255] },
] as const;

// Exact centre pixels at the worked-example settings (Color #00ff33, Strength 100), from the probe.
// Every pre-rounding channel there is at least 0.33 away from a .5 boundary.
const WORKED_AT_100: Record<string, readonly number[]> = {
  red: [0, 125, 25, 255],
  green: [0, 246, 49, 255],
  blue: [0, 46, 9, 255],
  gray: [0, 209, 42, 255],
  black: [0, 0, 0, 255],
  white: [255, 255, 255, 255],
};

// At the starting values (#2251ff, Strength 45) the probe's pre-rounding floats for the red block
// (151.257, 32.157, 110.457) and the green block (53.212, 206.549, 114.75) sit within 0.05 of a .5
// boundary, so a browser's own 8-bit canvas blender could land one step away from the spec-formula
// rounding there. The landing accordingly quotes only the blue block for the default run, and the
// live default replay below asserts blue, black and white exactly.
const DEFAULT_AT_45: Record<string, readonly number[]> = {
  blue: [0, 11, 194, 255],
  black: [0, 0, 0, 255],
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

async function colorize(page: Page) {
  const filename = 'swatches-colorized.png';
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('colorize-image landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/colorize-image/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/colorize-image\/$/);
  await expect(page.getByRole('heading', { name: 'Colorize Image', level: 1 })).toBeVisible();

  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  for (const id of ['colorize-steps', 'worked-example', 'tint-math', 'limits-output', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Fixture matches the worked example: 360 x 60 px, six opaque blocks at the quoted centres.
  const fixture = await readFile(fixturePng);
  expect(fixture.length).toBe(787);
  await expect(sharp(fixture).metadata()).resolves.toMatchObject({ format: 'png', width: 360, height: 60 });
  for (const { x, y, input } of CENTRES) {
    expect(await pixel(fixture, x, y)).toEqual(input);
  }

  // Steps quote the real controls: one file field, the Color picker at #2251ff, the typed
  // Strength number starting at 45, and the run action.
  const steps = page.locator('.cz-steps');
  await expect(steps).toContainText('Choose file(s)');
  await expect(steps).toContainText('Color');
  await expect(steps).toContainText('#2251ff');
  await expect(steps).toContainText('Strength');
  await expect(steps).toContainText('45');
  await expect(steps).toContainText('typed number, not a slider');
  await expect(steps).toContainText('no second colour');
  await expect(steps).toContainText('no mode selector');
  await expect(steps).toContainText('Colorize Image');
  await expect(steps).toContainText('swatches-colorized.png');

  // The transform is described as the coded canvas fill, not a restoration or region-aware effect.
  await expect(page.locator('section[aria-labelledby="colorize-steps"]')).toContainText('no region selection');

  // Worked example: exact output values at #00ff33 / Strength 100, plus the quoted default blue.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const value of ['rgb(0, 125, 25)', 'rgb(0, 246, 49)', 'rgb(0, 46, 9)', 'rgb(0, 209, 42)', 'rgb(0, 0, 0)', 'rgb(255, 255, 255)', 'rgb(0, 11, 194)']) {
    await expect(worked).toContainText(value);
  }
  await expect(worked).toContainText('Black and white do not move');

  // Blend math: the blend mode's own luminosity weights, colour vs grayscale handling, clipping.
  const math = page.locator('section[aria-labelledby="tint-math"]');
  await expect(math).toContainText('0.3R + 0.59G + 0.11B');
  await expect(math).toContainText('SetLum(tint, Lum(input))');
  await expect(math).toContainText('no hue of its own');

  // The formula detail stays in closed details until opened.
  const technical = page.locator('details.cz-technical').first();
  await expect(technical).not.toHaveAttribute('open', '');
  await expect(technical.locator('> div')).toBeHidden();
  await technical.locator('summary').click();
  await expect(technical.locator('> div')).toBeVisible();
  await expect(technical).toContainText("globalCompositeOperation = 'color'");
  await expect(technical).toContainText('SetLum(Cs, Lum(Cb))');
  await expect(technical).toContainText('156.06');
  await expect(technical).toContainText('no per-pixel JavaScript loop');
  await expect(technical).toContainText(/falls back to\s*#2251ff/);

  // Limits carry the verified 40-megapixel cap and output naming.
  const limits = page.locator('section[aria-labelledby="limits-output"]');
  await expect(limits).toContainText('40,000,000');
  await expect(limits).toContainText('39,992,976');
  await expect(limits).toContainText('40,005,625');
  await expect(limits).toContainText('swatches-colorized.png');

  // Failure detail stays in closed details until opened, with the processor's verbatim messages.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Image exceeds the 40-megapixel browser canvas limit.');
  const failureDetails = failures.locator('details.cz-technical');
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

test('colorize-image fixture runs through the real controls: exact pixels at default and at #00ff33 / 100', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/colorize-image/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  // Choosing the file opens the workspace stage, revealing the secondary Color and Strength fields
  // that are hidden on the landing stage; the first run below is at their starting values.
  const color = page.locator('[name="color"]');
  const strength = page.locator('[name="strength"]');
  await expect(color).toBeVisible();
  await expect(strength).toBeVisible();
  await expect(color).toHaveValue('#2251ff');
  await expect(strength).toHaveValue('45');

  // Default run: no control is touched, so Color #2251ff at Strength 45 applies.
  const atDefault = await colorize(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('swatches-colorized.png (360 × 60).');
  await expect(sharp(atDefault).metadata()).resolves.toMatchObject({ format: 'png', width: 360, height: 60 });
  for (const centre of CENTRES) {
    const expected = DEFAULT_AT_45[centre.name as keyof typeof DEFAULT_AT_45];
    if (!expected) continue;
    expect(await pixel(atDefault, centre.x, centre.y), centre.name).toEqual([...expected]);
  }

  // Worked-example run: set the secondary fields now that the stage is open, then run again.
  await color.fill('#00ff33');
  if ((await color.inputValue()) !== '#00ff33') {
    await page.evaluate(() => {
      const el = document.querySelector<HTMLInputElement>('input[name="color"]');
      if (el) {
        el.value = '#00ff33';
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
  }
  await expect(color).toHaveValue('#00ff33');
  await strength.fill('100');
  await expect(strength).toHaveValue('100');

  const atWorked = await colorize(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('swatches-colorized.png (360 × 60).');
  await expect(sharp(atWorked).metadata()).resolves.toMatchObject({ format: 'png', width: 360, height: 60 });
  for (const centre of CENTRES) {
    expect(await pixel(atWorked, centre.x, centre.y), centre.name).toEqual([...WORKED_AT_100[centre.name]]);
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('colorize-image refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not colorized.
  await page.goto('/image-tools/colorize-image/');
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/colorize-image/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/colorize-image/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image first.');
});

test('colorize-image landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/colorize-image/');
    await expectPublicGuide(page);
    await expect(page.locator('.cz-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for colorize-image stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/colorize-image/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cz-section')).toHaveCount(0);
});
