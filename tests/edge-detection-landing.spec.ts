import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures: five tiny opaque PNGs made by .scratch/edge-detection-probe/probe.mjs —
// step.png (16 x 12, black | white), soft-step.png (16 x 12, gray 80 | gray 112),
// colour-step.png (16 x 12, blue | red), flat.png (12 x 12, flat rust) and
// impulse.png (9 x 9, one gray 100 pixel at (4, 4) on black).
// The processor (src/tools/suite/images-extras.ts, slug 'edge-detection') has an explicit
// per-pixel JS loop: gray[i] = R*0.299 + G*0.587 + B*0.114 in a Float32Array, then
// gx/gy from the two 3x3 Sobel kernels with neighbour coordinates clamped to the picture
// edge, mag = Math.min(255, Math.hypot(gx, gy)) written to R, G and B with alpha 255.
// That arithmetic is plain JS evaluated the same way in the browser canvas ImageData loop
// and in the Node probe (Float32Array, Math.hypot and Uint8ClampedArray assignment behave
// identically), and the opaque PNG fixtures decode to exact integer pixels, so the values
// below are asserted exactly, border pixels included. The closest pre-rounding magnitude to
// a .5 boundary is colour-step's 188.7 (0.2 away); every other sampled magnitude is an
// integer, hypot(100, 100) = 141.42..., or clamped far past 255.
// Fixtures are never served from the landing page.
const fixturePath = (name: string) =>
  fileURLToPath(new URL(`./fixtures/examples/edge-detection/${name}`, import.meta.url));

interface Sample {
  x: number;
  y: number;
  expected: readonly number[];
}

const FIXTURES = [
  {
    file: 'step.png',
    bytes: 105,
    width: 16,
    height: 12,
    download: 'step-edges.png',
    meta: 'step-edges.png (16 × 12).',
    inputs: [
      { x: 3, y: 6, px: [0, 0, 0, 255] },
      { x: 12, y: 6, px: [255, 255, 255, 255] },
    ],
    samples: [
      { x: 0, y: 0, expected: [0, 0, 0, 255] },
      { x: 3, y: 6, expected: [0, 0, 0, 255] },
      { x: 7, y: 6, expected: [255, 255, 255, 255] },
      { x: 8, y: 6, expected: [255, 255, 255, 255] },
      { x: 12, y: 6, expected: [0, 0, 0, 255] },
      { x: 7, y: 0, expected: [255, 255, 255, 255] },
      { x: 8, y: 0, expected: [255, 255, 255, 255] },
      { x: 15, y: 0, expected: [0, 0, 0, 255] },
      { x: 7, y: 11, expected: [255, 255, 255, 255] },
      { x: 15, y: 11, expected: [0, 0, 0, 255] },
    ] as Sample[],
  },
  {
    file: 'soft-step.png',
    bytes: 108,
    width: 16,
    height: 12,
    download: 'soft-step-edges.png',
    meta: 'soft-step-edges.png (16 × 12).',
    inputs: [
      { x: 3, y: 6, px: [80, 80, 80, 255] },
      { x: 12, y: 6, px: [112, 112, 112, 255] },
    ],
    samples: [
      { x: 3, y: 6, expected: [0, 0, 0, 255] },
      { x: 7, y: 6, expected: [128, 128, 128, 255] },
      { x: 8, y: 6, expected: [128, 128, 128, 255] },
      { x: 7, y: 0, expected: [128, 128, 128, 255] },
      { x: 12, y: 6, expected: [0, 0, 0, 255] },
    ] as Sample[],
  },
  {
    file: 'colour-step.png',
    bytes: 109,
    width: 16,
    height: 12,
    download: 'colour-step-edges.png',
    meta: 'colour-step-edges.png (16 × 12).',
    inputs: [
      { x: 3, y: 6, px: [0, 0, 255, 255] },
      { x: 12, y: 6, px: [255, 0, 0, 255] },
    ],
    samples: [
      { x: 3, y: 6, expected: [0, 0, 0, 255] },
      { x: 7, y: 6, expected: [189, 189, 189, 255] },
      { x: 8, y: 6, expected: [189, 189, 189, 255] },
      { x: 7, y: 0, expected: [189, 189, 189, 255] },
    ] as Sample[],
  },
  {
    file: 'flat.png',
    bytes: 103,
    width: 12,
    height: 12,
    download: 'flat-edges.png',
    meta: 'flat-edges.png (12 × 12).',
    inputs: [
      { x: 6, y: 6, px: [200, 120, 60, 255] },
      { x: 0, y: 0, px: [200, 120, 60, 255] },
    ],
    samples: [
      { x: 0, y: 0, expected: [0, 0, 0, 255] },
      { x: 6, y: 6, expected: [0, 0, 0, 255] },
      { x: 11, y: 0, expected: [0, 0, 0, 255] },
      { x: 0, y: 11, expected: [0, 0, 0, 255] },
      { x: 11, y: 11, expected: [0, 0, 0, 255] },
      { x: 6, y: 0, expected: [0, 0, 0, 255] },
    ] as Sample[],
  },
  {
    file: 'impulse.png',
    bytes: 104,
    width: 9,
    height: 9,
    download: 'impulse-edges.png',
    meta: 'impulse-edges.png (9 × 9).',
    inputs: [
      { x: 4, y: 4, px: [100, 100, 100, 255] },
      { x: 0, y: 0, px: [0, 0, 0, 255] },
    ],
    samples: [
      { x: 0, y: 0, expected: [0, 0, 0, 255] },
      { x: 4, y: 4, expected: [0, 0, 0, 255] },
      { x: 3, y: 4, expected: [200, 200, 200, 255] },
      { x: 5, y: 4, expected: [200, 200, 200, 255] },
      { x: 4, y: 3, expected: [200, 200, 200, 255] },
      { x: 4, y: 5, expected: [200, 200, 200, 255] },
      { x: 3, y: 3, expected: [141, 141, 141, 255] },
      { x: 5, y: 3, expected: [141, 141, 141, 255] },
      { x: 3, y: 5, expected: [141, 141, 141, 255] },
      { x: 5, y: 5, expected: [141, 141, 141, 255] },
      { x: 4, y: 2, expected: [0, 0, 0, 255] },
      { x: 2, y: 4, expected: [0, 0, 0, 255] },
      { x: 8, y: 8, expected: [0, 0, 0, 255] },
    ] as Sample[],
  },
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

async function applyEdges(page: Page, filename: string) {
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('edge-detection landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/edge-detection/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/edge-detection\/$/);
  await expect(page.getByRole('heading', { name: 'Edge Detection', level: 1 })).toBeVisible();

  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  for (const id of ['edge-steps', 'worked-example', 'how-gradient-works', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Fixtures match the worked example: exact sizes and exact input pixels at the quoted points.
  for (const fixture of FIXTURES) {
    const buffer = await readFile(fixturePath(fixture.file));
    expect(buffer.length, fixture.file).toBe(fixture.bytes);
    await expect(sharp(buffer).metadata()).resolves.toMatchObject({ format: 'png', width: fixture.width, height: fixture.height });
    for (const point of fixture.inputs) {
      expect(await pixel(buffer, point.x, point.y), `${fixture.file} input (${point.x},${point.y})`).toEqual(point.px);
    }
  }

  // Steps quote the real controls: one file field with the registry accept list, no other field,
  // and the run action. The accept attribute on the rendered picker carries the same list.
  const steps = page.locator('.edge-steps');
  await expect(steps).toContainText('Choose file');
  await expect(steps).toContainText('.png');
  await expect(steps).toContainText('.heic');
  await expect(steps).toContainText('.tga');
  await expect(steps).toContainText('no threshold, intensity, blur or kernel-choice');
  await expect(steps).toContainText('Edge Detection');
  await expect(steps).toContainText('step-edges.png');
  await expect(steps).toContainText('step-edges.png (16 × 12).');
  await expect(page.locator('input[type=file]').first()).toHaveAttribute('accept', /\.png.*\.tga/);

  // Worked example: exact output values for the step, soft step, colour step, flat field and impulse.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const value of [
    'rgb(0, 0, 0)',
    'rgb(255, 255, 255)',
    'rgb(128, 128, 128)',
    'rgb(189, 189, 189)',
    'rgb(200, 200, 200)',
    'rgb(141, 141, 141)',
    'step.png (16 × 12 px)',
    'soft-step.png',
    'colour-step.png',
    'flat.png (12 × 12 px)',
    'impulse.png (9 × 9 px)',
    'both pixels reach',
  ]) {
    await expect(worked).toContainText(value);
  }

  // Gradient: the coded grayscale weights, Sobel kernels, clamped magnitude and clamped borders.
  const mapping = page.locator('section[aria-labelledby="how-gradient-works"]');
  await expect(mapping).toContainText('R×0.299 + G×0.587 + B×0.114');
  await expect(mapping).toContainText('min(255, hypot(gx, gy))');
  await expect(mapping).toContainText('no threshold step');
  await expect(mapping).toContainText('no thinning');
  await expect(mapping).toContainText('no separate blur pass');
  await expect(mapping).toContainText('clamped to the nearest edge pixel');
  await expect(mapping).toContainText('alpha written as 255');

  // The hand-worked step, colour-step and impulse arithmetic stays in closed details until opened.
  const technical = page.locator('details.edge-technical').first();
  await expect(technical).not.toHaveAttribute('open', '');
  await expect(technical.locator('> div')).toBeHidden();
  await technical.locator('summary').click();
  await expect(technical.locator('> div')).toBeVisible();
  await expect(technical).toContainText('47.175');
  await expect(technical).toContainText('188.7');
  await expect(technical).toContainText('rounds to 189');
  await expect(technical).toContainText('Float32Array');
  await expect(technical).toContainText('magnitude of 256');
  await expect(technical).toContainText('141.42');

  // Limits live in closed detail until opened, with the 40-megapixel cap and verbatim messages.
  const limits = page.locator('section[aria-labelledby="limits-and-output"]');
  const limitDetails = limits.locator('details.edge-technical');
  await expect(limitDetails).not.toHaveAttribute('open', '');
  await expect(limitDetails.locator('> div')).toBeHidden();
  await limitDetails.locator('summary').click();
  await expect(limitDetails.locator('> div')).toBeVisible();
  await expect(limitDetails).toContainText('40,000,000');
  await expect(limitDetails).toContainText('39,992,976');
  await expect(limitDetails).toContainText('40,005,625');
  await expect(limitDetails).toContainText('Image exceeds the 40-megapixel browser canvas limit.');
  await expect(limitDetails).toContainText('step-edges.png');
  await expect(limitDetails).toContainText('step-edges.png (16 × 12).');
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

test('edge-detection fixtures run through the real controls: exact pixels including borders', async ({ page }) => {
  test.setTimeout(120_000);
  for (const fixture of FIXTURES) {
    await page.goto('/image-tools/edge-detection/');
    await page.locator('input[type=file]').setInputFiles(fixturePath(fixture.file));

    // The file is the only field, so the run applies the fixed Sobel pipeline with nothing to set.
    const out = await applyEdges(page, fixture.download);
    await expect(page.locator('[data-wb-meta]')).toContainText(fixture.meta);
    await expect(sharp(out).metadata()).resolves.toMatchObject({ format: 'png', width: fixture.width, height: fixture.height });
    for (const sample of fixture.samples) {
      expect(await pixel(out, sample.x, sample.y), `${fixture.file} (${sample.x},${sample.y})`).toEqual([...sample.expected]);
    }
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('edge-detection refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not processed.
  await page.goto('/image-tools/edge-detection/');
  await page.locator('input[type=file]').setInputFiles({ name: 'step.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/edge-detection/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/edge-detection/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image first.');
});

test('edge-detection landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/edge-detection/');
    await expectPublicGuide(page);
    await expect(page.locator('.edge-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for edge-detection stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/edge-detection/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.edge-section')).toHaveCount(0);
});
