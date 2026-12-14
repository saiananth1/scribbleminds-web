import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Worked example fixtures (probe-generated in .scratch/batch-compress-probe/probe.mjs):
// three PNGs re-encoded to JPG at quality 70 with unchanged dimensions.
// The live tool decodes with createImageBitmap and encodes with canvas.toBlob
// (src/tools/suite/images-extras.ts), so browser byte counts differ from the
// sharp probe counts asserted below; browser replays assert format, names,
// dimensions and pixels instead.
const example = (name: string) => fileURLToPath(new URL(`./fixtures/examples/batch-compress/${name}`, import.meta.url));
const noisyInput = example('noisy-photo.png');
const gradientInput = example('gradient-scene.png');
const tinyInput = example('tiny-solid.png');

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

async function downloadNamed(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('batch-compress landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/batch-compress/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/batch-compress\/$/);
  await expect(page.getByRole('heading', { name: 'Batch Compress', level: 1 })).toBeVisible();

  for (const id of ['compress-steps', 'worked-example', 'downloads-naming', 'settings-limits', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  const stackText = (await page.locator('.tool-marketing-stack').textContent()) ?? '';
  for (const pattern of BANNED) {
    expect(stackText, String(pattern)).not.toMatch(pattern);
  }

  // The private probe inputs really have the recorded bytes/dimensions, and a
  // sharp re-encode at the defaults (JPG, quality 70) reproduces the probe rows
  // quoted in the landing table — including the tiny file growing.
  const probeRows: Array<[string, number, number, number, number]> = [
    // [name, width, height, inputBytes, sharpJpg70Bytes]
    ['noisy-photo.png', 240, 160, 115652, 20485],
    ['gradient-scene.png', 240, 120, 57513, 1431],
    ['tiny-solid.png', 48, 32, 149, 278],
  ];
  for (const [name, width, height, inputBytes, jpgBytes] of probeRows) {
    const file = await readFile(example(name));
    expect(file.length, name).toBe(inputBytes);
    await expect(sharp(file).metadata(), name).resolves.toMatchObject({ format: 'png', width, height });
    const jpg = await sharp(file).jpeg({ quality: 70 }).toBuffer();
    expect(jpg.length, `${name} sharp jpg70`).toBe(jpgBytes);
    await expect(sharp(jpg).metadata(), `${name} jpg`).resolves.toMatchObject({ format: 'jpeg', width, height });
  }

  // Steps quote the real controls; the worked example carries the probe numbers.
  const steps = page.locator('.bc-steps');
  await expect(steps).toContainText('Choose files');
  await expect(steps).toContainText('Format');
  await expect(steps).toContainText('Quality');
  await expect(steps).toContainText('Batch Compress');
  await expect(steps).toContainText('Delivered as ZIP.');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  for (const text of ['115,652', '20,485', '-82.3%', '57,513', '1,431', '-97.5%', '149 bytes', '278 bytes', '86.6%', 'grows', '240 × 160', '48 × 32', 'sharp re-encode']) {
    await expect(worked).toContainText(text);
  }

  const downloads = page.locator('section[aria-labelledby="downloads-naming"]');
  await expect(downloads).toContainText('converted-images.zip');
  await expect(downloads).toContainText('tiny-solid.jpg');
  await expect(downloads).toContainText('Duplicate stems');
  await expect(downloads).toContainText('No numbering is added');

  const settings = page.locator('section[aria-labelledby="settings-limits"]');
  await expect(settings).toContainText('clamped to 1–100');
  await expect(settings).toContainText('no effect at Format');
  await expect(page.locator('section[aria-labelledby="settings-limits"] a[href="/image-tools/compress-image/"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="downloads-naming"] a[href="/image-tools/resize-image/"]')).toBeVisible();

  // Limits detail stays in a closed disclosure, with the verified caps inside it.
  const details = page.locator('.bc-technical');
  expect(await details.evaluate((el: HTMLDetailsElement) => el.open)).toBe(false);
  const technicalText = (await settings.textContent()) ?? '';
  expect(technicalText).toContain('first 20 chosen files are decoded');
  expect(technicalText).toContain('40,000,000 pixels');
  expect(technicalText).toContain('.heic');

  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('One bad file stops the whole batch');
  await expect(failures).toContainText('Image exceeds the 40-megapixel browser canvas limit.');
  await expect(failures).toContainText('21 or more files chosen');
  await expect(failures).toContainText('Could not encode image.');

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

test('batch-compress fixtures run through the real controls: three files download as one ZIP at unchanged dimensions', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/batch-compress/');
  await page.locator('input[type=file]').setInputFiles([noisyInput, gradientInput, tinyInput]);

  // Defaults from the registry: Format jpg, Quality 70 — one setting for the batch.
  await expect(page.getByLabel('Format', { exact: true })).toHaveValue('jpg');
  await expect(page.getByLabel('Quality', { exact: true })).toHaveValue('70');

  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toContainText('Converted 3 image(s) to JPG. Delivered as ZIP.');

  const zip = await downloadNamed(page, 'converted-images.zip');
  const entries = parseStoredZip(zip);
  expect(entries.map(({ name }) => name)).toEqual(['noisy-photo.jpg', 'gradient-scene.jpg', 'tiny-solid.jpg']);

  const dims: Array<[number, number]> = [[240, 160], [240, 120], [48, 32]];
  for (const [index, entry] of entries.entries()) {
    await expect(sharp(entry.data).metadata(), entry.name).resolves.toMatchObject({
      format: 'jpeg',
      width: dims[index][0],
      height: dims[index][1],
    });
  }

  // The noisy PNG shrinks a lot as JPG (exact browser bytes differ; direction holds).
  expect(entries[0].data.length).toBeLessThan(115652 / 2);

  // Pixels survive the re-encode: magenta block in the gradient, red in the tiny file.
  const [gr, gg, gb] = await pixel(entries[1].data, 120, 60);
  expect(gr).toBeGreaterThan(230);
  expect(gg).toBeLessThan(90);
  expect(gb).toBeGreaterThan(180);
  const [tr, tg, tb] = await pixel(entries[2].data, 24, 16);
  expect(tr).toBeGreaterThan(200);
  expect(tg).toBeGreaterThan(20);
  expect(tg).toBeLessThan(80);
  expect(tb).toBeGreaterThan(20);
  expect(tb).toBeLessThan(80);
});

test('batch-compress single file downloads alone, not as a ZIP', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/image-tools/batch-compress/');
  await page.locator('input[type=file]').setInputFiles([tinyInput]);
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toContainText('Converted 1 image(s) to JPG.');
  await expect(page.locator('[data-wb-meta]')).not.toContainText('Delivered as ZIP.');

  const single = await downloadNamed(page, 'tiny-solid.jpg');
  await expect(sharp(single).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 48, height: 32 });
  await expect(page.getByRole('link', { name: 'Download converted-images.zip', exact: true })).toHaveCount(0);
});

test('batch-compress one undecodable file stops the whole batch, an empty selection is refused, and a 21st file fails the run', async ({ page }) => {
  test.setTimeout(90_000);

  // Code path: loadBitmaps Promise.all(createImageBitmap) with no per-file
  // catch (images-extras.ts), so one bad file rejects the whole run and the
  // decoder message — not a repo string — is shown with no download.
  await page.goto('/image-tools/batch-compress/');
  await page.locator('input[type=file]').setInputFiles([
    { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('broken') },
    { name: 'noisy-photo.png', mimeType: 'image/png', buffer: await readFile(noisyInput) },
  ]);
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 60000 });
  expect(((await page.getByRole('alert').textContent()) ?? '').trim().length).toBeGreaterThan(0);
  await expect(page.getByRole('link', { name: 'Download converted-images.zip', exact: true })).toHaveCount(0);

  // No files chosen: the processor's own verbatim refusal.
  await page.goto('/image-tools/batch-compress/');
  await page.locator('input[type=file]').setInputFiles([tinyInput]);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toHaveText('Choose at least one image first.');
  await expect(page.getByRole('link', { name: /Download converted-images\.zip/ })).toHaveCount(0);

  // Only the first 20 files are decoded (files.slice(0, 20)); the processor loop
  // then fails on the 21st, so no ZIP is delivered for a 21-file batch.
  await page.goto('/image-tools/batch-compress/');
  const tinyBytes = await readFile(tinyInput);
  await page.locator('input[type=file]').setInputFiles(
    Array.from({ length: 21 }, (_, i) => ({
      name: `tiny-${String(i + 1).padStart(2, '0')}.png`,
      mimeType: 'image/png',
      buffer: tinyBytes,
    })),
  );
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 60000 });
  expect(((await page.getByRole('alert').textContent()) ?? '').trim().length).toBeGreaterThan(0);
  await expect(page.getByRole('link', { name: 'Download converted-images.zip', exact: true })).toHaveCount(0);
});

test('batch-compress landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/batch-compress/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for batch-compress stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/batch-compress/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bc-steps')).toHaveCount(0);
});
