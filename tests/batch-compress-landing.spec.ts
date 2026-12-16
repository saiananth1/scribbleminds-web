import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

test('batch-compress landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/batch-compress/');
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
