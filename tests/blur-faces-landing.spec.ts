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
const exampleSource = fileURLToPath(new URL('../public/examples/blur-faces/synthetic-faces.png', import.meta.url));
const exampleResult = fileURLToPath(new URL('../public/examples/blur-faces/synthetic-faces-blur.png', import.meta.url));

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

test('blur-faces landing shows the manual-box guide, worked example, strength ladder and limits, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/blur-faces/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/blur-faces\/$/);
  await expect(page.getByRole('heading', { name: 'Blur faces', level: 1 })).toBeVisible();

  // Section shell: sticky jump nav, section headings focusable, back-to-tool links.
  for (const id of ['manual-boxes', 'worked-example', 'blur-steps', 'file-requirements', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Manual truth: no detector, first box click-centred, extras by fields only, whole rectangle blurred.
  const manual = page.locator('section[aria-labelledby="manual-boxes"]');
  await expect(manual).toContainText('There is no face detector');
  await expect(manual).toContainText('up to three');
  await expect(manual).toContainText('Include third area');
  await expect(manual).toContainText('does not');
  await expect(manual).toContainText('one pixel outside');

  // Worked example: before/after pair with the probe-measured change counts.
  const pair = page.locator('.bf-pair');
  await expect(pair.locator('img')).toHaveCount(2);
  await expect(pair).toContainText('synthetic-faces-blur.png');
  await expect(pair).toContainText('12,160 pixels inside');
  await expect(page.locator('a.bf-download[href="/examples/blur-faces/synthetic-faces.png"]')).toBeVisible();

  // The published source and result really show the manual-box blur quoted in the guide.
  const before = await readFile(exampleSource);
  const after = await readFile(exampleResult);
  expect(before.length).toBe(1350);
  expect(after.length).toBe(9625);
  await expect(sharp(before).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 120 });
  await expect(sharp(after).metadata()).resolves.toMatchObject({ format: 'png', width: 240, height: 120 });
  expect(await changedCounts(before, after)).toEqual({ inChanged: 12_160, inTotal: 12_160, outChanged: 0 });
  expect(await pixel(before, 50, 56)).toEqual([32, 30, 34, 255]); // left eye
  expect(await pixel(after, 50, 56)).toEqual([201, 174, 153, 255]); // eye melted to near-skin
  expect(await pixel(after, 64, 56)).toEqual([197, 165, 139, 255]); // skin between the eyes
  expect(await pixel(after, 64, 74)).toEqual([200, 189, 166, 255]); // mouth melted
  expect(await pixel(after, 162, 56)).toEqual([186, 160, 141, 255]); // right eye, second box
  expect(await pixel(after, 125, 60)).toEqual([233, 236, 239, 255]); // between boxes: unchanged
  expect(await pixel(after, 9, 107)).toEqual([200, 30, 30, 255]); // red marker: unchanged

  // Steps quote the real controls; strength carries the measured ladder; requirements carry the verified caps.
  const steps = page.locator('.bf-steps');
  await expect(steps).toContainText('Choose image');
  await expect(steps).toContainText('Area width (%)');
  await expect(steps).toContainText('Include second area');
  await expect(steps).toContainText('Blur strength (%)');
  await expect(steps).toContainText('Blur faces');
  await expect(steps).toContainText('name-blur.png');
  const strength = page.locator('section[aria-labelledby="blur-steps"]');
  await expect(strength).toContainText('[175, 149, 127]');
  await expect(strength).toContainText('within 7 values');
  await expect(strength).toContainText('75 (default)');
  await expect(strength).toContainText('Preview clicks move only the first box');
  const requirements = page.locator('section[aria-labelledby="file-requirements"]');
  await expect(requirements).toContainText('16 MiB');
  await expect(requirements).toContainText('4,096 px');
  await expect(requirements).toContainText('12.5 megapixels');
  await expect(requirements).toContainText('48 frames');
  await expect(requirements).toContainText('first displayed frame');
  await expect(requirements).toContainText('your-file-blur.png');
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('The selected area must fit within the image. Update its position and size.');
  await expect(failures).toContainText('no face found');

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity).toHaveLength(6);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('blur-faces worked example replays through the real controls: both ticked boxes blur in one run, unticked areas stay sharp, oversized and invalid files are refused', async ({ page }) => {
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
    await expect(page.locator('.bf-pair')).toBeVisible();
    await expect(page.locator('.bf-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for blur-faces stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/blur-faces/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bf-pair')).toHaveCount(0);
});
