import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 360 x 60 px PNG with six opaque 60 px blocks (black, pure red, pure green,
// pure blue, grey 128, skin rgb(200,150,120)), made by .scratch/image-filters-probe/probe.mjs.
// The processor (src/tools/suite/images-extras.ts:842-860, slug 'image-filters') contains no
// weights, no per-pixel loop and no overlay: it reads String(values.preset || 'noir'), assigns
// ctx.filter = filters[preset] ?? filters.noir (eight exact chains, lines 846-853), drawImages
// the decoded bitmap once, resets the filter to none, and encodes a same-size PNG named
// `${stem}-${preset}.png`. The probe replicates the documented CSS filter math for each function
// in the coded order on straight RGBA (clamp after each function, round at the end); its
// hand-derived noir/warm/mono anchors match the replication exactly. Equivalence limit, asserted
// below: a live engine applies its own canvas filter implementation and may round or clamp
// between the chained functions, so Chromium centre pixels are asserted within +-3 per channel
// (alpha exact) rather than byte-exact. This Playwright WebKit build ignores ctx.filter on
// drawImage(), so its replay is exact-but-unfiltered, unlike Chromium. The exact table is claimed
// for opaque pixels only. The fixture is never served from the page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/image-filters/swatches.png', import.meta.url));

const CENTRES = [
  { name: 'black', x: 30, y: 30, input: [0, 0, 0, 255] },
  { name: 'red', x: 90, y: 30, input: [255, 0, 0, 255] },
  { name: 'green', x: 150, y: 30, input: [0, 255, 0, 255] },
  { name: 'blue', x: 210, y: 30, input: [0, 0, 255, 255] },
  { name: 'grey128', x: 270, y: 30, input: [128, 128, 128, 255] },
  { name: 'skin', x: 330, y: 30, input: [200, 150, 120, 255] },
] as const;

// Probe centre pixels per replayed preset (hand-derived anchors match exactly in the probe).
const EXPECTED: Record<string, Record<string, readonly number[]>> = {
  noir: {
    black: [0, 0, 0, 255],
    red: [33, 33, 33, 255],
    green: [180, 180, 180, 255],
    blue: [0, 0, 0, 255],
    grey128: [118, 118, 118, 255],
    skin: [153, 153, 153, 255],
  },
  warm: {
    black: [0, 0, 0, 255],
    red: [221, 27, 52, 255],
    green: [99, 221, 11, 255],
    blue: [0, 27, 181, 255],
    grey128: [154, 138, 123, 255],
    skin: [225, 164, 133, 255],
  },
  mono: {
    black: [0, 0, 0, 255],
    red: [48, 48, 48, 255],
    green: [187, 187, 187, 255],
    blue: [10, 10, 10, 255],
    grey128: [128, 128, 128, 255],
    skin: [161, 161, 161, 255],
  },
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

async function applyPreset(page: Page, preset: string) {
  const filename = `swatches-${preset}.png`;
  await page.locator('[data-wb-run]').click();
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('image-filters landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/image-filters/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/image-filters\/$/);
  await expect(page.getByRole('heading', { name: 'Image Filters', level: 1 })).toBeVisible();

  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  for (const id of ['preset-steps', 'worked-example', 'eight-looks', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Fixture matches the worked example: 360 x 60 px, six opaque blocks at the quoted centres.
  const fixture = await readFile(fixturePng);
  expect(fixture.length).toBe(557);
  await expect(sharp(fixture).metadata()).resolves.toMatchObject({ format: 'png', width: 360, height: 60 });
  for (const { x, y, input } of CENTRES) {
    expect(await pixel(fixture, x, y)).toEqual(input);
  }

  // Steps quote the real controls: the single file field and its extensions, the Preset combobox
  // starting at noir with all eight values, no intensity control, the run action, the download
  // name and the result-line format.
  const steps = page.locator('.flt-steps');
  await expect(steps).toContainText('Choose file(s)');
  await expect(steps).toContainText('Choose file');
  await expect(steps).toContainText('Or drop a file here');
  await expect(steps).toContainText('one image per run');
  await expect(steps).toContainText('.png');
  await expect(steps).toContainText('.tiff');
  await expect(steps).toContainText('.heic');
  await expect(steps).toContainText('.tga');
  await expect(steps).toContainText('Preset');
  await expect(steps).toContainText('starts at');
  for (const preset of ['noir', 'warm', 'matte', 'vivid', 'fade', 'cool', 'mono', 'chrome']) {
    await expect(steps).toContainText(preset);
  }
  await expect(page.locator('section[aria-labelledby="preset-steps"]')).toContainText('no intensity slider');
  await expect(steps).toContainText('Image Filters');
  await expect(steps).toContainText('swatches-noir.png');
  await expect(steps).toContainText('swatches-warm.png');
  await expect(steps).toContainText('swatches-noir.png (360 × 60).');

  // Worked example: exact probe output values for noir, warm and mono, the shared grayscale step
  // and the noir-vs-mono parting contrast/brightness steps.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const value of [
    'rgb(33, 33, 33)',
    'rgb(48, 48, 48)',
    'rgb(221, 27, 52)',
    'rgb(0, 27, 181)',
    'rgb(180, 180, 180)',
    'rgb(187, 187, 187)',
    'rgb(10, 10, 10)',
    'rgb(118, 118, 118)',
    'rgb(128, 128, 128)',
    'rgb(154, 138, 123)',
    'rgb(225, 164, 133)',
    'rgb(153, 153, 153)',
    'rgb(161, 161, 161)',
    'round(0.2126R + 0.7152G + 0.0722B)',
  ]) {
    await expect(worked).toContainText(value);
  }
  await expect(worked).toContainText('identical first step');
  await expect(worked).toContainText('grayscale(1)');
  await expect(worked).toContainText('contrast(1.25)');
  await expect(worked).toContainText('brightness(0.92)');
  await expect(worked).toContainText('unit or two');

  // The eight looks: every chain quoted verbatim, the single ctx.filter assignment, no pixel loop
  // or overlay, and the name-vs-value readings for cool and chrome.
  const looks = page.locator('section[aria-labelledby="eight-looks"]');
  for (const chain of [
    'grayscale(1) contrast(1.25) brightness(0.92)',
    'sepia(0.45) saturate(1.25) hue-rotate(-12deg)',
    'contrast(0.9) brightness(1.06) saturate(0.82)',
    'saturate(1.7) contrast(1.15)',
    'contrast(0.85) brightness(1.12) saturate(0.7) sepia(0.18)',
    'saturate(1.1) hue-rotate(18deg) brightness(1.03)',
    'grayscale(1) contrast(1.08)',
    'saturate(0.35) contrast(1.2) brightness(1.04)',
  ]) {
    await expect(looks).toContainText(chain);
  }
  await expect(looks).toContainText('ctx.filter = filters[preset] ?? filters.noir');
  await expect(looks).toContainText('no per-pixel loop');
  await expect(looks).toContainText('no tint or overlay drawn after');
  await expect(looks).toContainText('rgb(76, 0, 255)');
  await expect(looks).toContainText('rgb(129, 18, 18)');
  await expect(looks).toContainText('does not lay a blue tint');

  // Limits live in closed detail until opened, with the canvas-filter engine note, the
  // 40-megapixel cap and the processor's verbatim messages.
  const limits = page.locator('section[aria-labelledby="limits-and-output"]');
  const limitDetails = limits.locator('details.flt-technical');
  await expect(limitDetails).not.toHaveAttribute('open', '');
  await expect(limitDetails.locator('> div')).toBeHidden();
  await limitDetails.locator('summary').click();
  await expect(limitDetails.locator('> div')).toBeVisible();
  await expect(limitDetails).toContainText('40,000,000');
  await expect(limitDetails).toContainText('39,992,976');
  await expect(limitDetails).toContainText('40,005,625');
  await expect(limitDetails).toContainText('Image exceeds the 40-megapixel browser canvas limit.');
  await expect(limitDetails).toContainText('swatches-noir.png');
  await expect(limitDetails).toContainText('swatches-warm.png');
  await expect(limitDetails).toContainText('swatches-chrome.png');
  await expect(limitDetails).toContainText('uses the canvas filter');
  await expect(limitDetails).toContainText('contains no weights at all');
  await expect(limitDetails).toContainText('Playwright WebKit build');
  await expect(limitDetails).toContainText('came out unfiltered');
  await expect(limitDetails).toContainText('unit or two');
  await expect(limitDetails).toContainText('falls back to the');
  await expect(limitDetails).toContainText('noir chain');
  await expect(limitDetails).toContainText('no options object to the bitmap decoder');
  await expect(limitDetails).toContainText('Choose an image first.');
  await expect(limitDetails).toContainText('Canvas 2D context is unavailable.');
  await expect(limitDetails).toContainText('Could not encode image.');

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

// Live replay through the real controls. Preset starts at noir, so the first run touches no
// select; warm and mono follow via the Preset combobox. Per the probe, Chromium centre pixels are
// asserted within +-3 per channel (its canvas filter may round or clamp between the chained
// functions; alpha stays exact); this Playwright WebKit build ignores ctx.filter on drawImage()
// and returns the input pixels unchanged.
test('image-filters fixture runs through the real controls: noir, warm and mono centre pixels per engine', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto('/image-tools/image-filters/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  const presetSelect = page.getByRole('combobox', { name: 'Preset', exact: true });
  await expect(presetSelect).toBeVisible();
  await expect(presetSelect).toHaveValue('noir');

  const isChromium = testInfo.project.name === 'desktop-chromium';

  for (const preset of ['noir', 'warm', 'mono']) {
    if (preset !== 'noir') {
      await presetSelect.selectOption(preset);
      await expect(presetSelect).toHaveValue(preset);
    }
    const out = await applyPreset(page, preset);
    await expect(page.locator('[data-wb-meta]')).toContainText(`swatches-${preset}.png (360 × 60).`);
    await expect(sharp(out).metadata()).resolves.toMatchObject({ format: 'png', width: 360, height: 60 });
    for (const centre of CENTRES) {
      const actual = await pixel(out, centre.x, centre.y);
      if (!isChromium) {
        expect(actual, `${preset} ${centre.name}`).toEqual([...centre.input]);
      } else {
        const expected = EXPECTED[preset]![centre.name]!;
        expect(actual[3], `${preset} ${centre.name} alpha`).toBe(expected[3]);
        for (let c = 0; c < 3; c += 1) {
          expect(Math.abs(actual[c]! - expected[c]!), `${preset} ${centre.name} channel ${c}`).toBeLessThanOrEqual(3);
        }
      }
    }
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('image-filters refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(120_000);

  // A non-image named .png is refused by the decoder, not filtered.
  await page.goto('/image-tools/image-filters/');
  await page.locator('input[type=file]').setInputFiles({ name: 'swatches.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/image-filters/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/image-filters/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image first.');
});

test('image-filters landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/image-filters/');
    await expectPublicGuide(page);
    await expect(page.locator('.flt-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for image-filters stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/image-filters/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.flt-section')).toHaveCount(0);
});
