import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Published example: a synthetic 240 x 120 px PNG (two face-like ovals with dark eyes and
// mouths on a pale backdrop, plus a red marker square; no real people's photos). The result
// beside it is the probe output of the tool's own rectangles()/blurArea() logic run on the
// same @imagemagick/magick-wasm build the browser worker loads
// (.scratch/blur-faces-probe/probe.mjs ports image-edits.ts:69-103; there is no face
// detector in the code path -- boxes are manual percentages). The live replay below compares
// changed-inside / unchanged-outside behaviour and key pixels, mirroring
// tests/image-tools.spec.ts, rather than PNG bytes.
const exampleSource = fileURLToPath(new URL('./fixtures/examples/blur-faces/synthetic-faces.png', import.meta.url));
const exampleResult = fileURLToPath(new URL('./fixtures/examples/blur-faces/synthetic-faces-blur.png', import.meta.url));

// Worked edit in the landing: area 1 Left 12 Top 14 Area 31% x 66%, area 2 Left 57 Top 14
// Area 31% x 66% ticked on, Blur strength 25. On 240 x 120 those boxes are x 28..103 and
// x 136..211, y 16..95 (76 x 80 px each); sigma = 76 x (0.05 + 0.25 x 0.7) = 17.1 px.
const workedAreas = [
  { x: 28, y: 16, width: 76, height: 80 },
  { x: 136, y: 16, width: 76, height: 80 },
];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function changedCounts(before: Buffer, after: Buffer) {
  const a = await sharp(before).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(after).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const inside = new Set<number>();
  for (const area of workedAreas) {
    for (let y = area.y; y < area.y + area.height; y++) {
      for (let x = area.x; x < area.x + area.width; x++) inside.add(y * a.info.width + x);
    }
  }
  let inChanged = 0;
  let outChanged = 0;
  for (let i = 0; i < a.info.width * a.info.height; i++) {
    const o = i * 4;
    if (a.data[o] === b.data[o] && a.data[o + 1] === b.data[o + 1] && a.data[o + 2] === b.data[o + 2] && a.data[o + 3] === b.data[o + 3]) continue;
    if (inside.has(i)) inChanged++;
    else outChanged++;
  }
  return { inChanged, inTotal: inside.size, outChanged };
}

async function blur(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Blur faces', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

async function setWorkedBoxes(page: Page, includeSecond: boolean) {
  await page.getByLabel('Left edge (%)', { exact: true }).fill('12');
  await page.getByLabel('Top edge (%)', { exact: true }).fill('14');
  await page.getByLabel('Area width (%)', { exact: true }).fill('31');
  await page.getByLabel('Area height (%)', { exact: true }).fill('66');
  await page.getByLabel('Blur strength (%)', { exact: true }).fill('25');
  if (includeSecond) {
    await page.getByLabel('Include second area').check();
    await page.getByLabel('Second area left edge (%)', { exact: true }).fill('57');
    await page.getByLabel('Second area top edge (%)', { exact: true }).fill('14');
    await page.getByLabel('Second area width (%)', { exact: true }).fill('31');
    await page.getByLabel('Second area height (%)', { exact: true }).fill('66');
  }
}

test('blur-faces landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/blur-faces/');
});

test('blur-faces test fixture runs through the real controls: both ticked boxes blur in one run, unticked areas stay sharp, oversized and invalid files are refused', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const original = await readFile(exampleSource);

  // Published settings: two ticked boxes at strength 25 blur both faces in one download.
  await page.goto('/image-tools/blur-faces/');
  await page.locator('input[type=file]').setInputFiles(exampleSource);
  await setWorkedBoxes(page, true);
  const blurred = await blur(page, 'synthetic-faces-blur.png');
  await expect(sharp(blurred).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 120 });
  expect(await changedCounts(original, blurred)).toEqual({ inChanged: 12_160, inTotal: 12_160, outChanged: 0 });
  // Inside the boxes the eye and mouth pixels are gone (no longer their original colours);
  // outside, every spot-check pixel is byte-identical to the source.
  expect(await pixel(blurred, 50, 56)).not.toEqual(await pixel(original, 50, 56));
  expect(await pixel(blurred, 162, 56)).not.toEqual(await pixel(original, 162, 56));
  expect(await pixel(blurred, 64, 74)).not.toEqual(await pixel(original, 64, 74));
  expect(await pixel(blurred, 125, 60)).toEqual(await pixel(original, 125, 60));
  expect(await pixel(blurred, 9, 107)).toEqual(await pixel(original, 9, 107));
  expect(await pixel(blurred, 64, 8)).toEqual(await pixel(original, 64, 8));
  await expect(page.getByRole('img', { name: 'Preview of the finished image' })).toBeVisible();

  // First box only: the unticked second face stays exactly sharp (mirrors image-tools.spec.ts).
  await page.goto('/image-tools/blur-faces/');
  await page.locator('input[type=file]').setInputFiles(exampleSource);
  await setWorkedBoxes(page, false);
  const firstOnly = await blur(page, 'synthetic-faces-blur.png');
  expect(await pixel(firstOnly, 50, 56)).not.toEqual(await pixel(original, 50, 56));
  expect(await pixel(firstOnly, 162, 56)).toEqual(await pixel(original, 162, 56));
  expect(await pixel(firstOnly, 176, 56)).toEqual(await pixel(original, 176, 56));

  // An oversized ticked area is rejected with the published rectangle message, no download.
  await page.getByLabel('Include second area').check();
  await page.getByLabel('Second area left edge (%)', { exact: true }).fill('80');
  await page.getByLabel('Second area width (%)', { exact: true }).fill('50');
  await page.getByRole('button', { name: 'Blur faces', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/The selected area must fit within the image\. Update its position and size\./);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  // Over the 4,096 px side cap: refused with the published dimensions message.
  await page.goto('/image-tools/blur-faces/');
  const wide = await sharp({ create: { width: 4097, height: 4, channels: 3, background: 'white' } }).png().toBuffer();
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.png', mimeType: 'image/png', buffer: wide });
  await page.getByRole('button', { name: 'Blur faces', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/exceeds the dimension or frame limits\. Try a smaller image or a shorter animation\./);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  // A non-image named .png is refused as unreadable, not blurred.
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await page.getByRole('button', { name: 'Blur faces', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  expect(uploads).toEqual([]);
});

test('blur-faces landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/blur-faces/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for blur-faces stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/blur-faces/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bf-pair')).toHaveCount(0);
});
