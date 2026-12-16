import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

test('image-filters landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/image-filters/');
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
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for image-filters stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/image-filters/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.flt-section')).toHaveCount(0);
});
