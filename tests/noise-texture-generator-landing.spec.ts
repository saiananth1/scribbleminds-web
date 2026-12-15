import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Processor: src/tools/suite/images-workbench-suite.ts slug
// 'noise-texture-generator' (lines 167-187); fields from
// src/tools/suite/registry.ts:2055ff (size 400 64-2048 step 16,
// intensity 32 4-128 step 2, baseColor #f7f7f7). Per pixel the code draws
// one Math.random() delta = Math.round((rng-0.5)*2*intensity), adds that same
// delta to R, G and B with 0-255 clamps, writes alpha 255, on a square
// size x size canvas. No wrap/mirror/periodic logic: opposite edges are
// independent draws, so the guide states tiling truthfully instead of
// claiming the "seamless"/"tileable" wording in the meta/instructions as
// engineered. RNG is seedless, so live runs assert statistics (dims, PNG
// format, mean near base, bounded range, regenerate differs) never exact
// pixels. Deterministic expectations (clamped sizes, metas, filenames) come
// from tests/fixtures/examples/noise-texture-generator/cases.json, written
// by .scratch/noise-texture-generator-probe/probe.mjs.
const ROUTE = '/image-tools/noise-texture-generator/';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/noise-texture-generator/cases.json', import.meta.url),
);

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
  /entirely on your device/i,
  /100% local/i,
];

interface NoiseCase {
  name: string;
  size: number | null;
  intensity: number | null;
  baseColor: string | null;
  clampedSize: number;
  clampedIntensity: number;
  baseRgb: [number, number, number];
  meta: string;
  filename: string;
}

interface CaseBook {
  cases: NoiseCase[];
}

async function loadCases(): Promise<CaseBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as CaseBook;
}

async function imageMean(buffer: Buffer): Promise<number> {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  const n = info.width * info.height;
  for (let i = 0; i < data.length; i += 4) sum += data[i];
  return sum / n;
}

async function cornerMean(buffer: Buffer, edge: number): Promise<number> {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  let n = 0;
  for (let y = 0; y < Math.min(edge, info.height); y += 1) {
    for (let x = 0; x < Math.min(edge, info.width); x += 1) {
      const o = (y * info.width + x) * 4;
      sum += data[o];
      n += 1;
    }
  }
  return sum / n;
}

test('noise-texture-generator landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadCases();
  const defaults = book.cases.find((entry) => entry.name === 'defaults')!;

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/noise-texture-generator\/$/);
  await expect(page.getByRole('heading', { name: 'Noise Texture PNG Generator', level: 1 })).toBeVisible();

  for (const id of ['noise-steps', 'worked-example', 'how-grain-works', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // No example files or landing downloads: the guide carries no download links.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // Steps quote the real controls at their registry starting values.
  const steps = page.locator('section[aria-labelledby="noise-steps"]');
  await expect(steps).toContainText('Tile size (px)');
  await expect(steps).toContainText('Grain intensity');
  await expect(steps).toContainText('Base tint');
  await expect(steps).toContainText('400');
  await expect(steps).toContainText('32');
  await expect(steps).toContainText('#f7f7f7');
  await expect(steps).toContainText('Generate Noise');
  await expect(steps).toContainText(defaults.meta);
  await expect(steps).toContainText(defaults.filename);

  // Worked example reports probe statistics, never exact pixels, and states
  // the tiling limit plainly.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('242.5');
  await expect(worked).toContainText('13.3');
  await expect(worked).toContainText('215');
  await expect(worked).toContainText('255');
  await expect(worked).toContainText('41');
  await expect(worked).toContainText('R = G = B');
  await expect(worked).toContainText('overstates the code');

  // Mechanism names the single shared draw and the verbatim clamps.
  const how = page.locator('section[aria-labelledby="how-grain-works"]');
  await expect(how).toContainText('Math.random()');
  await expect(how).toContainText('Math.max(64, Math.min(2048');
  await expect(how).toContainText('Math.max(4, Math.min(128');
  await expect(how).toContainText('no seed');
  await expect(how).toContainText('34, 81, 255');

  // Limits live in closed detail until opened, with verbatim stop messages.
  const limits = page.locator('section[aria-labelledby="limits-and-output"]');
  const details = limits.locator('details.nz-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('runs at 64');
  await expect(details).toContainText('runs at 2048');
  await expect(details).toContainText('noise-64px.png');
  await expect(details).toContainText('noise-2048px.png');
  await expect(details).toContainText('40,000,000');
  await expect(details).toContainText('Image dimensions exceed the 40-megapixel browser canvas limit.');
  await expect(details).toContainText('Canvas 2D context is unavailable.');
  await expect(details).toContainText('Could not encode image.');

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

test('noise-texture-generator replay at 64px: square PNG dims, corner mean near base, regenerate differs', async ({ page }) => {
  test.setTimeout(120_000);
  const book = await loadCases();
  const small = book.cases.find((entry) => entry.name === 'small-64')!;
  const base = small.baseRgb[0];

  await page.goto(ROUTE);
  // Landing stage: the first run click opens the workspace (staging check).
  await page.locator('[data-wb-run]').click();
  const sizeField = page.getByRole('spinbutton', { name: 'Tile size (px)', exact: true });
  await expect(sizeField).toBeVisible();
  await expect(sizeField).toHaveValue('400');
  const intensityField = page.getByRole('spinbutton', { name: 'Grain intensity', exact: true });
  await expect(intensityField).toBeVisible();
  await expect(intensityField).toHaveValue('32');

  // Small size keeps the download fast and the statistics tight.
  await sizeField.fill('64');
  await expect(sizeField).toHaveValue('64');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toHaveText(small.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  const link = page.getByRole('link', { name: `Download ${small.filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const hrefBefore = await link.getAttribute('href');
  expect(hrefBefore, 'blob href present').toBeTruthy();
  const [firstDownload] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(firstDownload.suggestedFilename()).toBe(small.filename);
  const firstBytes = await readFile((await firstDownload.path())!);
  await expect(sharp(firstBytes).metadata()).resolves.toMatchObject({ format: 'png', width: 64, height: 64 });
  // Base #f7f7f7 is 247; the 255 clamp pulls the mean about 4.5 below base.
  // Whole-image tolerance is tight (n=4096); the 8x8 corner is wider (n=64).
  const wholeMean = await imageMean(firstBytes);
  expect(wholeMean).toBeGreaterThan(base - 9);
  expect(wholeMean).toBeLessThanOrEqual(base);
  const corner = await cornerMean(firstBytes, 8);
  expect(corner).toBeGreaterThan(base - 14);
  expect(corner).toBeLessThanOrEqual(base + 5);

  // Regenerate: same settings, fresh seedless draw, so the object URL changes.
  await page.locator('[data-wb-run]').click();
  await expect
    .poll(async () => page.getByRole('link', { name: `Download ${small.filename}`, exact: true }).getAttribute('href'), {
      timeout: 15000,
    })
    .not.toBe(hrefBefore);
  const linkAfter = page.getByRole('link', { name: `Download ${small.filename}`, exact: true });
  const [secondDownload] = await Promise.all([page.waitForEvent('download'), linkAfter.click()]);
  expect(secondDownload.suggestedFilename()).toBe(small.filename);
  const secondBytes = await readFile((await secondDownload.path())!);
  await expect(sharp(secondBytes).metadata()).resolves.toMatchObject({ format: 'png', width: 64, height: 64 });
  expect(secondBytes.equals(firstBytes)).toBe(false);
  await expect(page.locator('[data-wb-meta]')).toHaveText(small.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('noise-texture-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for noise-texture-generator stays noindex and carries no landing guide', async ({ page }: { page: Page }) => {
  await page.goto('/app/noise-texture-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.nz-section')).toHaveCount(0);
});
