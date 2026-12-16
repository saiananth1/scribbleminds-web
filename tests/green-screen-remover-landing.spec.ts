import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a generated 600 x 60 px PNG with ten opaque 60 px blocks (exact key, pure green,
// near key, core boundary, just outside core, ramp middle, tolerance boundary, greenish teal,
// dark green, rust), made by .scratch/green-screen-remover-probe/probe.mjs.
// The processor (src/tools/suite/images-extras.ts, slug 'green-screen-remover') has an explicit
// per-pixel JS loop: dist = Math.hypot(R-keyR, G-keyG, B-keyB), and only where dist < tolerance
// does it assign alpha = Math.round(255 * Math.max(0, (dist - tolerance*0.4) / Math.max(1, tolerance*0.6))).
// RGB bytes are never written and there is no despill. That arithmetic is plain JS evaluated the
// same way in the browser and in the Node probe, and the opaque PNG fixture decodes to exact
// integer pixels, so the alphas below are asserted exactly for every run. RGB is asserted
// exactly only where the output alpha is 255: faded pixels pass through canvas premultiplied
// storage and PNG encoding, which can requantise their RGB bytes (the landing quotes loop
// values for those, not encoded bytes). The closest pre-rounding alpha to a .5 boundary in the
// fixture runs is the teal block at the defaults, 227.55 (0.05 away). It is never served from
// the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/green-screen-remover/screen.png', import.meta.url));

const CENTRES = [
  { name: 'exact key', x: 30, y: 30, input: [0, 200, 60, 255] },
  { name: 'pure green', x: 90, y: 30, input: [0, 255, 0, 255] },
  { name: 'near key', x: 150, y: 30, input: [20, 190, 50, 255] },
  { name: 'core boundary', x: 210, y: 30, input: [32, 200, 60, 255] },
  { name: 'just outside core', x: 270, y: 30, input: [33, 200, 60, 255] },
  { name: 'ramp middle', x: 330, y: 30, input: [56, 200, 60, 255] },
  { name: 'tolerance boundary', x: 390, y: 30, input: [80, 200, 60, 255] },
  { name: 'greenish teal', x: 450, y: 30, input: [40, 180, 120, 255] },
  { name: 'dark green', x: 510, y: 30, input: [0, 100, 0, 255] },
  { name: 'rust', x: 570, y: 30, input: [200, 120, 60, 255] },
] as const;

// Exact output alphas at the defaults (Key color green rgb(0,200,60), Tolerance 80), from the probe.
const AT_DEFAULT_ALPHA: Record<string, number> = {
  'exact key': 0,
  'pure green': 255,
  'near key': 0,
  'core boundary': 0,
  'just outside core': 5,
  'ramp middle': 128,
  'tolerance boundary': 255,
  'greenish teal': 228,
  'dark green': 255,
  'rust': 255,
};

// Exact output alphas with Custom key color (hex) #00ff00 at Tolerance 80 (probe): only the
// pure-green block sits at distance 0; every other block is now beyond the band.
const AT_CUSTOM_ALPHA: Record<string, number> = {
  'exact key': 255,
  'pure green': 0,
  'near key': 255,
  'core boundary': 255,
  'just outside core': 255,
  'ramp middle': 255,
  'tolerance boundary': 255,
  'greenish teal': 255,
  'dark green': 255,
  'rust': 255,
};

// Exact output alphas at Tolerance 100 with the green preset restored (probe): the core widens
// to distance 40, so the distance-33 block reaches alpha 0 and the ramp stretches to 100.
const AT_TOL100_ALPHA: Record<string, number> = {
  'exact key': 0,
  'pure green': 176,
  'near key': 0,
  'core boundary': 0,
  'just outside core': 0,
  'ramp middle': 68,
  'tolerance boundary': 170,
  'greenish teal': 148,
  'dark green': 255,
  'rust': 255,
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

async function applyKeyed(page: Page) {
  const filename = 'screen-keyed.png';
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  const previousHref = (await link.count()) > 0 ? await link.getAttribute('href') : null;
  await page.locator('[data-wb-run]').click();
  await expect(link).toBeVisible({ timeout: 60000 });
  if (previousHref) {
    // A previous run's link is already visible; wait for this run's blob to replace it.
    await page.waitForFunction(
      (prev) => {
        const anchor = [...document.querySelectorAll('a')].find((a) => /Download screen-keyed\.png/.test(a.textContent || ''));
        return anchor !== undefined && anchor.getAttribute('href') !== prev;
      },
      previousHref,
      { timeout: 60000 },
    );
  }
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('green-screen-remover landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/green-screen-remover/');
});

test('green-screen-remover fixture runs through the real controls: exact alphas at defaults, at custom #00ff00 and at Tolerance 100', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/green-screen-remover/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  // Choosing the file opens the workspace stage, revealing the secondary fields that are
  // hidden on the landing stage; the first run below is at their starting values.
  const keyColor = page.locator('[name="keyColor"]');
  const tolerance = page.locator('[name="tolerance"]');
  const customColor = page.locator('[name="customColor"]');
  await expect(keyColor).toBeVisible();
  await expect(tolerance).toBeVisible();
  await expect(customColor).toBeVisible();
  await expect(keyColor).toHaveValue('green');
  await expect(tolerance).toHaveValue('80');
  await expect(customColor).toHaveValue('');

  // Default run: Key color green rgb(0,200,60), Tolerance 80, no custom colour.
  const atDefault = await applyKeyed(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('screen-keyed.png (600 × 60).');
  await expect(sharp(atDefault).metadata()).resolves.toMatchObject({ format: 'png', width: 600, height: 60 });
  for (const centre of CENTRES) {
    const out = await pixel(atDefault, centre.x, centre.y);
    expect(out[3], `${centre.name} alpha`).toBe(AT_DEFAULT_ALPHA[centre.name]);
    if (AT_DEFAULT_ALPHA[centre.name] === 255) {
      expect(out, `${centre.name} rgba`).toEqual(centre.input);
    }
  }

  // Custom run: #00ff00 as the key colour at the same Tolerance. Only the pure-green block
  // is removed now; the former exact-key block is 81.39 away and stays opaque.
  await customColor.fill('#00ff00');
  await expect(customColor).toHaveValue('#00ff00');

  const atCustom = await applyKeyed(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('screen-keyed.png (600 × 60).');
  await expect(sharp(atCustom).metadata()).resolves.toMatchObject({ format: 'png', width: 600, height: 60 });
  for (const centre of CENTRES) {
    const out = await pixel(atCustom, centre.x, centre.y);
    expect(out[3], `${centre.name} alpha`).toBe(AT_CUSTOM_ALPHA[centre.name]);
    if (AT_CUSTOM_ALPHA[centre.name] === 255) {
      expect(out, `${centre.name} rgba`).toEqual(centre.input);
    }
  }

  // Tolerance run: clear the custom colour, restore the green preset, set Tolerance 100.
  await customColor.fill('');
  await tolerance.fill('100');
  await expect(customColor).toHaveValue('');
  await expect(tolerance).toHaveValue('100');

  const atTol100 = await applyKeyed(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('screen-keyed.png (600 × 60).');
  await expect(sharp(atTol100).metadata()).resolves.toMatchObject({ format: 'png', width: 600, height: 60 });
  for (const centre of CENTRES) {
    const out = await pixel(atTol100, centre.x, centre.y);
    expect(out[3], `${centre.name} alpha`).toBe(AT_TOL100_ALPHA[centre.name]);
    if (AT_TOL100_ALPHA[centre.name] === 255) {
      expect(out, `${centre.name} rgba`).toEqual(centre.input);
    }
  }
});

// Documented in the landing but not exercised here: "Canvas 2D context is unavailable." and
// "Could not encode image." cannot be forced through the real controls. The refusals below are
// reachable end-to-end, including the no-file guard on the app workspace.
test('green-screen-remover refuses a bad file, an over-cap image and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  // A non-image named .png is refused by the decoder, not keyed.
  await page.goto('/image-tools/green-screen-remover/');
  await page.locator('input[type=file]').setInputFiles({ name: 'screen.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(/createImageBitmap|decod/i);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 6500 x 6500 = 42,250,000 px passes the 40,000,000-pixel canvas cap: refused verbatim.
  await page.goto('/image-tools/green-screen-remover/');
  const huge = await sharp({ create: { width: 6500, height: 6500, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/green-screen-remover/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose a green/blue screen photo first.');
});

test('green-screen-remover landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/green-screen-remover/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for green-screen-remover stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/green-screen-remover/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gs-section')).toHaveCount(0);
});
