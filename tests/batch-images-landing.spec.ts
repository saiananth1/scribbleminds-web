import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Worked-example fixtures (probe-generated in .scratch/batch-images-probe/probe.mjs):
// wide-scene 480x240, tall-icon 160x320 (transparent corners), tiny-dot 80x80.
// The live tool decodes with createImageBitmap and encodes with canvas.toBlob
// (src/tools/suite/images-extras.ts), so browser byte counts differ from the
// sharp probe counts asserted below; browser replays assert format, names,
// dimensions and pixels instead.
const example = (name: string) => fileURLToPath(new URL(`./fixtures/examples/batch-images/${name}`, import.meta.url));
const wideInput = example('wide-scene.png');
const tallInput = example('tall-icon.png');
const tinyInput = example('tiny-dot.png');

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

// The tool writes stored (method 0) ZIP entries via src/tools/zip.ts.
function parseStoredZip(buffer: Buffer) {
  const entries: Array<{ name: string; data: Buffer }> = [];
  let pos = 0;
  while (pos + 30 <= buffer.length && buffer.readUInt32LE(pos) === 0x04034b50) {
    const method = buffer.readUInt16LE(pos + 8);
    const compressedSize = buffer.readUInt32LE(pos + 18);
    const nameLen = buffer.readUInt16LE(pos + 26);
    const extraLen = buffer.readUInt16LE(pos + 28);
    const nameStart = pos + 30;
    const dataStart = nameStart + nameLen + extraLen;
    expect(method, 'zip entry method').toBe(0);
    entries.push({
      name: buffer.toString('utf8', nameStart, nameStart + nameLen),
      data: buffer.subarray(dataStart, dataStart + compressedSize),
    });
    pos = dataStart + compressedSize;
  }
  return entries;
}

async function runBatch(page: Page) {
  await page.locator('button[data-wb-run]').click();
}

async function downloadNamed(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('batch-images landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/batch-images/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/batch-images\/$/);
  await expect(page.getByRole('heading', { name: 'Batch Images', level: 1 })).toBeVisible();

  for (const id of ['mode-steps', 'worked-example', 'mode-choice', 'limits-downloads', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  const stackText = (await page.locator('.tool-marketing-stack').textContent()) ?? '';
  for (const pattern of BANNED) {
    expect(stackText, String(pattern)).not.toMatch(pattern);
  }

  // The fixture inputs really have the recorded bytes/dimensions, and a sharp
  // resize to Width 200 as PNG reproduces the probe rows quoted in the landing
  // table — including the two smaller files growing (exact-width resize).
  const probeRows: Array<[string, number, number, number, number, number]> = [
    // [name, width, height, inputBytes, resizedHeight, sharpPngBytes]
    ['wide-scene.png', 480, 240, 108609, 100, 56926],
    ['tall-icon.png', 160, 320, 1834, 400, 3062],
    ['tiny-dot.png', 80, 80, 348, 200, 2020],
  ];
  for (const [name, width, height, inputBytes, resizedHeight, pngBytes] of probeRows) {
    const file = await readFile(example(name));
    expect(file.length, name).toBe(inputBytes);
    await expect(sharp(file).metadata(), name).resolves.toMatchObject({ format: 'png', width, height });
    const out = await sharp(file).resize(200, resizedHeight).png().toBuffer();
    expect(out.length, `${name} sharp resize200 png`).toBe(pngBytes);
    await expect(sharp(out).metadata(), `${name} resized`).resolves.toMatchObject({ format: 'png', width: 200, height: resizedHeight });
  }

  // Steps quote the real controls and defaults; the worked example carries the probe numbers.
  const steps = page.locator('.bi-steps');
  await expect(steps).toContainText('Choose file(s)');
  await expect(steps).toContainText('Mode');
  await expect(steps).toContainText('resize');
  await expect(steps).toContainText('82');
  await expect(steps).toContainText('1600');
  await expect(steps).toContainText('Batch Images');
  await expect(steps).toContainText('converted-images.zip');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const text of ['108,609', '56,926', '47.6%', '1,834', '3,062', '67.0%', '348 B', '2,020 B', '480.5%', '480 × 240', '160 × 320', '200 × 400', 'Upscaled', '2,376', '530 B', '248 B', 'sharp encoder']) {
    await expect(worked).toContainText(text);
  }

  const modeChoice = page.locator('section[aria-labelledby="mode-choice"]');
  await expect(modeChoice).toContainText('same encoding path as convert');
  await expect(modeChoice).toContainText('enlarge');
  await expect(modeChoice).toContainText('301 × 201');
  await expect(modeChoice).toContainText('200 × 134');
  await expect(modeChoice).toContainText('clamped to 1–100');
  await expect(modeChoice.locator('a[href="/image-tools/bulk-resize-images/"]')).toBeVisible();
  await expect(modeChoice.locator('a[href="/image-tools/batch-convert/"]')).toBeVisible();
  await expect(modeChoice.locator('a[href="/image-tools/batch-compress/"]')).toBeVisible();

  // Limits detail stays in a closed disclosure, with the verified output-canvas cap inside it.
  const limits = page.locator('section[aria-labelledby="limits-downloads"] details.bi-technical');
  await expect(limits).not.toHaveAttribute('open', '');
  await limits.locator('summary').click();
  await expect(limits).toContainText('40,000,000 pixels');
  await expect(limits).toContainText('1600 × 1371');
  await expect(limits).toContainText('not renumbered');
  await expect(limits).toContainText('stored');
  await expect(limits).toContainText('uncompressed');
  await expect(limits).toContainText('.heic');

  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('no partial ZIP');
  const failureDetails = failures.locator('details.bi-technical');
  await expect(failureDetails).not.toHaveAttribute('open', '');
  await failureDetails.locator('summary').click();
  await expect(failureDetails).toContainText('Image exceeds the 40-megapixel browser canvas limit.');
  await expect(failureDetails).toContainText('Choose at least one image first.');
  await expect(failureDetails).toContainText('Could not encode image.');
  await expect(failureDetails).toContainText('Canvas 2D context is unavailable.');

  // Structured data: this slug currently has no FAQ entries in its definition.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  if (faqNode) {
    expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
      await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
    );
    expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
      await page.locator('.faq-answer p').allTextContents(),
    );
  } else {
    await expect(page.locator('.faq-item')).toHaveCount(0);
  }

  expect(uploads).toEqual([]);
});

test('batch-images fixtures run through the real controls: resize to exact width 200 upscales smaller files into one ZIP', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/image-tools/batch-images/');
  await page.locator('input[type=file]').setInputFiles([wideInput, tallInput, tinyInput]);

  // Defaults from the registry: Mode convert, Format webp, Quality 82, Width 1600.
  await expect(page.getByLabel('Mode', { exact: true })).toHaveValue('convert');
  await expect(page.getByLabel('Format', { exact: true })).toHaveValue('webp');
  await expect(page.getByLabel('Quality', { exact: true })).toHaveValue('82');
  await expect(page.getByLabel('Width', { exact: true })).toHaveValue('1600');

  await page.locator('#wb-batch-images-mode').selectOption('resize');
  await page.locator('#wb-batch-images-format').selectOption('png');
  await page.locator('#wb-batch-images-width').fill('200');
  await runBatch(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Converted 3 image(s) to PNG. Delivered as ZIP.', { timeout: 60000 });

  const zip = await downloadNamed(page, 'converted-images.zip');
  const entries = parseStoredZip(zip);
  expect(entries.map(({ name }) => name)).toEqual(['wide-scene.png', 'tall-icon.png', 'tiny-dot.png']);
  await expect(page.getByRole('link', { name: 'Download wide-scene.png', exact: true })).toHaveCount(0);

  // Exact-width rule: the 480px file downscales, the 160px and 80px files upscale to 200px.
  await expect(sharp(entries[0].data).metadata()).resolves.toMatchObject({ format: 'png', width: 200, height: 100 });
  await expect(sharp(entries[1].data).metadata()).resolves.toMatchObject({ format: 'png', width: 200, height: 400, hasAlpha: true });
  await expect(sharp(entries[2].data).metadata()).resolves.toMatchObject({ format: 'png', width: 200, height: 200 });

  const widePixel = await pixel(entries[0].data, 10, 10);
  expect(Math.abs(widePixel[0] - 13)).toBeLessThanOrEqual(12);
  expect(Math.abs(widePixel[1] - 26)).toBeLessThanOrEqual(12);

  // Upscaled tall icon keeps its transparent corners, teal field and white centre.
  expect((await pixel(entries[1].data, 8, 8))[3]).toBe(0);
  const teal = await pixel(entries[1].data, 60, 100);
  expect(Math.abs(teal[0] - 26)).toBeLessThanOrEqual(8);
  expect(Math.abs(teal[1] - 152)).toBeLessThanOrEqual(8);
  expect(Math.abs(teal[2] - 80)).toBeLessThanOrEqual(8);
  const centre = await pixel(entries[1].data, 100, 200);
  expect(centre[0]).toBeGreaterThanOrEqual(245);
  expect(centre[1]).toBeGreaterThanOrEqual(245);
  expect(centre[2]).toBeGreaterThanOrEqual(245);

  const dotField = await pixel(entries[2].data, 20, 20);
  expect(Math.abs(dotField[0] - 224)).toBeLessThanOrEqual(8);
  expect(Math.abs(dotField[1] - 122)).toBeLessThanOrEqual(8);
  expect((await pixel(entries[2].data, 100, 100))[0]).toBeLessThanOrEqual(40);
});

test('batch-images convert/compress keep dimensions and ignore Width; a single file downloads alone; resize Width 0 keeps dimensions', async ({ page }) => {
  test.setTimeout(120_000);

  // Mode compress: same encode path as convert, so dimensions are unchanged
  // and the Width 1600 field has no effect despite being filled.
  await page.goto('/image-tools/batch-images/');
  await page.locator('input[type=file]').setInputFiles([tallInput, tinyInput]);
  await page.locator('#wb-batch-images-mode').selectOption('compress');
  await page.locator('#wb-batch-images-format').selectOption('png');
  await runBatch(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Converted 2 image(s) to PNG. Delivered as ZIP.', { timeout: 60000 });
  const zip = await downloadNamed(page, 'converted-images.zip');
  const entries = parseStoredZip(zip);
  expect(entries.map(({ name }) => name)).toEqual(['tall-icon.png', 'tiny-dot.png']);
  await expect(sharp(entries[0].data).metadata()).resolves.toMatchObject({ format: 'png', width: 160, height: 320 });
  await expect(sharp(entries[1].data).metadata()).resolves.toMatchObject({ format: 'png', width: 80, height: 80 });

  // Defaults replay, one file: downloads alone at original dimensions.
  // WebKit canvas falls back to PNG bytes for image/webp; the filename and
  // dimensions remain the contract (format name is browser-dependent).
  await page.goto('/image-tools/batch-images/');
  await page.locator('input[type=file]').setInputFiles(tallInput);
  await runBatch(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Converted 1 image(s) to WEBP.', { timeout: 60000 });
  await expect(page.locator('[data-wb-meta]')).not.toContainText('Delivered as ZIP.');
  const single = await downloadNamed(page, 'tall-icon.webp');
  const singleMeta = await sharp(single).metadata();
  expect(['webp', 'png']).toContain(singleMeta.format);
  expect(singleMeta).toMatchObject({ width: 160, height: 320, hasAlpha: true });
  expect((await pixel(single, 8, 8))[3]).toBe(0);
  await expect(page.getByRole('link', { name: 'Download converted-images.zip', exact: true })).toHaveCount(0);

  // Resize with Width 0: the resize branch requires Width > 0, so dimensions stay unchanged.
  await page.goto('/image-tools/batch-images/');
  await page.locator('input[type=file]').setInputFiles(tallInput);
  await page.locator('#wb-batch-images-mode').selectOption('resize');
  await page.locator('#wb-batch-images-format').selectOption('png');
  await page.locator('#wb-batch-images-width').fill('0');
  await runBatch(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Converted 1 image(s) to PNG.', { timeout: 60000 });
  const unresized = await downloadNamed(page, 'tall-icon.png');
  await expect(sharp(unresized).metadata()).resolves.toMatchObject({ format: 'png', width: 160, height: 320 });
});

test('batch-images refuses an empty selection, one bad file, an oversized output canvas (convert and resize), and a 21st file, with no download', async ({ page }) => {
  test.setTimeout(120_000);

  // No files chosen (uploaded then cleared): the processor's own verbatim refusal.
  await page.goto('/image-tools/batch-images/');
  await page.locator('input[type=file]').setInputFiles(tinyInput);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await runBatch(page);
  await expect(page.getByRole('alert')).toHaveText('Choose at least one image first.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Code path: loadBitmaps Promise.alls createImageBitmap for every file
  // before encoding, with no per-file catch, so one bad file rejects the
  // whole run and the browser's decode message (not a repo string) is shown.
  await page.goto('/image-tools/batch-images/');
  await page.locator('input[type=file]').setInputFiles([
    { name: 'tall-icon.png', mimeType: 'image/png', buffer: await readFile(tallInput) },
    { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') },
  ]);
  await runBatch(page);
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 60000 });
  expect(((await page.getByRole('alert').textContent()) ?? '').trim().length).toBeGreaterThan(0);
  await expect(page.locator('[data-wb-meta]')).toBeHidden();
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // 7000x6000 (42MP) in convert mode: output canvas is the input size, over the cap.
  const huge = await sharp({ create: { width: 7000, height: 6000, channels: 3, background: 'white' } }).jpeg().toBuffer();
  await page.goto('/image-tools/batch-images/');
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await runBatch(page);
  await expect(page.getByRole('alert')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // The cap is on the output canvas: resize mode at Width 7000 draws the
  // same 7000x6000 output and is refused with the same message, even though
  // the input file itself is unchanged.
  await page.goto('/image-tools/batch-images/');
  await page.locator('input[type=file]').setInputFiles({ name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  await page.locator('#wb-batch-images-mode').selectOption('resize');
  await page.locator('#wb-batch-images-width').fill('7000');
  await runBatch(page);
  await expect(page.getByRole('alert')).toHaveText('Image exceeds the 40-megapixel browser canvas limit.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Only the first 20 files are decoded (files.slice(0, 20)); the processor loop
  // then fails on the 21st, so no ZIP is delivered for a 21-file batch.
  await page.goto('/image-tools/batch-images/');
  const tinyBytes = await readFile(tinyInput);
  await page.locator('input[type=file]').setInputFiles(
    Array.from({ length: 21 }, (_, i) => ({
      name: `tiny-${String(i + 1).padStart(2, '0')}.png`,
      mimeType: 'image/png',
      buffer: tinyBytes,
    })),
  );
  await runBatch(page);
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 60000 });
  expect(((await page.getByRole('alert').textContent()) ?? '').trim().length).toBeGreaterThan(0);
  await expect(page.getByRole('link', { name: 'Download converted-images.zip', exact: true })).toHaveCount(0);
});

test('batch-images landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/batch-images/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for batch-images stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/batch-images/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bi-section')).toHaveCount(0);
});
