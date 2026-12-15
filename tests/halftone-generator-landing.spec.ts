import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 160 x 40 px PNG with eight opaque 20 px blocks (black, blue, red,
// gray 128, rust rgb(200,120,60), green, gray 240, white), made by
// .scratch/halftone-generator-probe/probe.mjs. The processor (src/tools/suite/images-extras.ts,
// slug 'halftone-generator') draws canvas circles, so its arc anti-aliasing cannot be replicated
// pixel-exactly in Node. The probe instead mirrors the coded geometry: centres at cell/2 stepping
// by cell, one sampled pixel at (floor(x), floor(y)), lum = (0.299R + 0.587G + 0.114B) / 255,
// radius = max(0, (1 - lum) * (cell / 2) * 0.95), drawn only when radius > 0.4, on #ffffff paper
// with #051c2c dots. Only cell-centre pixels are asserted live, and only where the outcome is
// solid regardless of rasterisation: radii of 1.9618 px or more at Cell size 10 (3.9235 px or
// more at Cell size 20), where the sampled pixel square lies fully inside the circle, or no dot
// at all. Gray 240 at Cell size 20 (radius 0.5588) is deliberately not asserted: its centre pixel
// is only partly covered. It is never served from the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/halftone-generator/tones.png', import.meta.url));

const DOT = [5, 28, 44, 255] as const;
const PAPER = [255, 255, 255, 255] as const;

// First-row sample points at the default Cell size 10: block centres x = block*20 + 5, y = 5.
const CENTRES = [
  { name: 'black', x: 5, y: 5, input: [0, 0, 0, 255], atDefault: DOT },
  { name: 'blue', x: 25, y: 5, input: [0, 0, 255, 255], atDefault: DOT },
  { name: 'red', x: 45, y: 5, input: [255, 0, 0, 255], atDefault: DOT },
  { name: 'gray128', x: 65, y: 5, input: [128, 128, 128, 255], atDefault: DOT },
  { name: 'rust', x: 85, y: 5, input: [200, 120, 60, 255], atDefault: DOT },
  { name: 'green', x: 105, y: 5, input: [0, 255, 0, 255], atDefault: DOT },
  { name: 'gray240', x: 125, y: 5, input: [240, 240, 240, 255], atDefault: PAPER },
  { name: 'white', x: 145, y: 5, input: [255, 255, 255, 255], atDefault: PAPER },
] as const;

// Sample points at Cell size 20: one centre per block, x = block*20 + 10, y = 10.
const AT_20 = [
  { name: 'black', x: 10, y: 10, expected: DOT },
  { name: 'blue', x: 30, y: 10, expected: DOT },
  { name: 'red', x: 50, y: 10, expected: DOT },
  { name: 'gray128', x: 70, y: 10, expected: DOT },
  { name: 'rust', x: 90, y: 10, expected: DOT },
  { name: 'green', x: 110, y: 10, expected: DOT },
  { name: 'white', x: 150, y: 10, expected: PAPER },
] as const;

const CORNERS = [
  { x: 0, y: 0 },
  { x: 159, y: 0 },
  { x: 0, y: 39 },
  { x: 159, y: 39 },
] as const;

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

async function applyHalftone(page: Page) {
  const filename = 'tones-halftone.png';
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('halftone-generator landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/halftone-generator/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/halftone-generator\/$/);
  await expect(page.getByRole('heading', { name: 'Halftone Generator', level: 1 })).toBeVisible();

  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  for (const id of ['halftone-steps', 'worked-example', 'how-grid-works', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Fixture matches the worked example: 160 x 40 px, eight opaque blocks at the quoted samples.
  const fixture = await readFile(fixturePng);
  expect(fixture.length).toBe(284);
  await expect(sharp(fixture).metadata()).resolves.toMatchObject({ format: 'png', width: 160, height: 40 });
  for (const { x, y, input } of CENTRES) {
    expect(await pixel(fixture, x, y)).toEqual(input);
  }

  // Steps quote the real controls: one file field with its extension list, the Cell size number
  // at its starting value with its coded clamp, and the run action with output name and result line.
  const steps = page.locator('.ht-steps');
  await expect(steps).toContainText('Choose file(s)');
  await expect(steps).toContainText('.png');
  await expect(steps).toContainText('.heic');
  await expect(steps).toContainText('.tga');
  await expect(steps).toContainText('Cell size');
  await expect(steps).toContainText('starting at 10');
  await expect(steps).toContainText('clamped in code to the range 4 to 40');
  await expect(steps).toContainText('no angle, dot colour, background colour, contrast or threshold control');
  await expect(steps).toContainText('Halftone Generator');
  await expect(steps).toContainText('tones-halftone.png');
  await expect(steps).toContainText('Halftone rendered with 10px cells.');

  // Worked example: exact radii, centre outcomes, and the gray-240 skip at Cell size 10.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const value of [
    'rgb(5, 28, 44)',
    'rgb(255, 255, 255)',
    '0.0000',
    '0.1140',
    '0.2990',
    '0.5020',
    '0.5376',
    '0.5870',
    '0.9412',
    '1.0000',
    '4.7500',
    '4.2085',
    '3.3298',
    '2.3657',
    '2.1965',
    '1.9618',
    '0.2794',
    '0.0000',
  ]) {
    await expect(worked).toContainText(value);
  }
  await expect(worked).toContainText('Dot size follows luminance alone, never hue');
  await expect(worked).toContainText('its radius of 0.2794 is not greater than 0.4');
  await expect(worked).toContainText('Doubling Cell size to 20 doubles every radius');

  // Grid: pitch and starting centre, single-sample rule, linear radius, area consequence, cutoff.
  const grid = page.locator('section[aria-labelledby="how-grid-works"]');
  await expect(grid).toContainText('no screen angle');
  await expect(grid).toContainText('(floor(x), floor(y))');
  await expect(grid).toContainText('not averaged over the cell');
  await expect(grid).toContainText('(0.299R + 0.587G + 0.114B) / 255');
  await expect(grid).toContainText('max(0, (1 − lum) × (cell / 2) × 0.95)');
  await expect(grid).toContainText('about 0.176');
  await expect(grid).toContainText('greater than 0.4 px');

  // Hand arithmetic, cell-dependent threshold and the no-centre edge stay in closed details.
  const technical = page.locator('details.ht-technical').first();
  await expect(technical).not.toHaveAttribute('open', '');
  await expect(technical.locator('> div')).toBeHidden();
  await technical.locator('summary').click();
  await expect(technical.locator('> div')).toBeVisible();
  await expect(technical).toContainText('137.08');
  await expect(technical).toContainText('(1 − 0.5376) × 4.75 = 2.1965');
  await expect(technical).toContainText('below 0.9158 at Cell size 10');
  await expect(technical).toContainText('below 0.7895 at Cell size 4');
  await expect(technical).toContainText('below 0.9789 at Cell size 40');
  await expect(technical).toContainText('all-white PNG at the same 4 × 4 px size');

  // Limits live in closed detail until opened, with the 40-megapixel cap and verbatim messages.
  const limits = page.locator('section[aria-labelledby="limits-and-output"]');
  const limitDetails = limits.locator('details.ht-technical');
  await expect(limitDetails).not.toHaveAttribute('open', '');
  await expect(limitDetails.locator('> div')).toBeHidden();
  await limitDetails.locator('summary').click();
  await expect(limitDetails.locator('> div')).toBeVisible();
  await expect(limitDetails).toContainText('40,000,000');
  await expect(limitDetails).toContainText('39,992,976');
  await expect(limitDetails).toContainText('40,005,625');
  await expect(limitDetails).toContainText('Image exceeds the 40-megapixel browser canvas limit.');
  await expect(limitDetails).toContainText('tones-halftone.png');
  await expect(limitDetails).toContainText('Halftone rendered with 10px cells.');
  await expect(limitDetails).toContainText('Halftone rendered with 20px cells.');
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

test('halftone-generator fixture runs through the real controls: cell-centre pixels at Cell size 10 and 20', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/halftone-generator/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  // Choosing the file opens the workspace stage, revealing the Cell size field that is hidden
  // on the landing stage; the first run below is at its starting value.
  const cellSize = page.locator('[name="cellSize"]');
  await expect(cellSize).toBeVisible();
  await expect(cellSize).toHaveValue('10');

  // Default run: no control is touched, so Cell size 10 applies.
  const atDefault = await applyHalftone(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Halftone rendered with 10px cells.');
  await expect(sharp(atDefault).metadata()).resolves.toMatchObject({ format: 'png', width: 160, height: 40 });
  for (const centre of CENTRES) {
    expect(await pixel(atDefault, centre.x, centre.y), centre.name).toEqual([...centre.atDefault]);
  }
  for (const corner of CORNERS) {
    expect(await pixel(atDefault, corner.x, corner.y), `corner ${corner.x},${corner.y}`).toEqual([...PAPER]);
  }

  // Custom run: Cell size 20 now that the stage is open, then run again. Gray 240 is not
  // asserted here (radius 0.5588 only partly covers its centre pixel).
  await cellSize.fill('20');
  await expect(cellSize).toHaveValue('20');

  const at20 = await applyHalftone(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Halftone rendered with 20px cells.');
  await expect(sharp(at20).metadata()).resolves.toMatchObject({ format: 'png', width: 160, height: 40 });
  for (const centre of AT_20) {
    expect(await pixel(at20, centre.x, centre.y), centre.name).toEqual([...centre.expected]);
  }
  for (const corner of CORNERS) {
    expect(await pixel(at20, corner.x, corner.y), `corner ${corner.x},${corner.y}`).toEqual([...PAPER]);
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('halftone-generator refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not screened.
  await page.goto('/image-tools/halftone-generator/');
  await page.locator('input[type=file]').setInputFiles({ name: 'tones.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/halftone-generator/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/halftone-generator/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image first.');
});

test('halftone-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/halftone-generator/');
    await expectPublicGuide(page);
    await expect(page.locator('.ht-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for halftone-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/halftone-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ht-section')).toHaveCount(0);
});
