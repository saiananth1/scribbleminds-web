import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-built by .scratch/tga-to-png-probe/probe.mjs; 18-byte little-endian header,
// BGR(A) pixel bytes, one logical 8x6 picture with R=20+30x, G=30+40y, B=10+15x+20y in
// display coordinates x=0 left, y=0 top):
//  - bottom-origin-24.tga (162 B): type 2, 24-bit, descriptor 0x00 (bottom-left, first stored
//    row is the display bottom row), no alpha.
//  - top-origin-32.tga (210 B): type 2, 32-bit, descriptor 0x28 (top-left + 8 alpha bits,
//    first stored row is the display top row), alpha by column 0, 32, 64, 96, 128, 160, 192, 255.
//  - rle-footer.tga (102 B): type 10 RLE 24-bit 8x4 with the 26-byte TGA 2.0 footer; packets
//    (run and raw) stay inside their rows.
// The probe mirrors src/tools/image/image-codecs.ts (identifyTga, then readImages with the repo
// Magick WASM x86 build: frameCount 1, autoOrient, sRGB normalization, strip, depth 8; convert
// to PNG with no alpha removal or quality step): blank size -> bottom24 PNG 288 B (8x6, no alpha
// channel), top32 PNG 342 B (8x6 RGBA), rle-footer PNG 170 B (8x4); every pixel matched the
// logical image exactly, including RGB under the alpha-0 column. The same RLE bytes without the
// footer are not identified (tgaVariant refusal), plain text is invalid, and a footer-bearing
// 4097x2 header passes identification but fails the 4,096 px dimension cap. Equivalence limit:
// the Node mirror does not install the worker's Magick ResourceLimits, so the oversize refusal
// was probed through the mirrored checkDimensions plus the worker's cap settings in
// image-worker.ts. Live replay asserts the probe lengths, format, dimensions and exact pixels.
// Browser byte-equality with the Node probe is not assumed beyond those asserted lengths
// (same approach as avif-to-png-landing.spec.ts).
//
// Engine expectation: 'desktop-chromium' asserts strictly — exact pixels, dimensions, lengths
// and refusal wording, with no loosening for engine differences. Decoding here is the bundled
// Magick WASM worker (image-worker.ts), not a native browser TGA decoder, createImageBitmap or
// canvas, so native TGA support differences between Chromium and WebKit should not change the
// decoded pixels; the mobile-webkit project runs the same strict assertions against the same
// WASM path. If WebKit ever diverges, that is a defect to surface, not a reason to weaken the
// Chromium expectations.
const fixtureDir = fileURLToPath(new URL('./fixtures/examples/tga-to-png/', import.meta.url));
const bottomTga = `${fixtureDir}bottom-origin-24.tga`;
const topTga = `${fixtureDir}top-origin-32.tga`;
const rleTga = `${fixtureDir}rle-footer.tga`;

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// BrowserWorkflow conversion tools carry [data-run], not [data-wb-run] (see avif-to-png spec).
async function convert(page: Page, filename: string) {
  await page.locator('[data-wb-run], [data-run]').click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('tga-to-png landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/tga-to-png/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/tga-to-png\/$/);
  await expect(page.getByRole('heading', { name: 'Convert TGA to PNG', level: 1 })).toBeVisible();

  // No downloadable examples in the guide, and none of the banned trust phrases in the visible copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|stays intact|no uploads? required|zero uploads/i,
  );

  // Section shell: section headings focusable, back-to-tool link.
  for (const id of ['convert-steps', 'worked-example', 'origin-and-alpha', 'rle-and-footer', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Fixture headers and stored pixel order: bottom-first row order in the 24-bit file (first stored
  // pixel is the display bottom-left BGR 110,230,20; last is the display top-right BGR 115,30,230),
  // top-first with BGRA sweep in the 32-bit file, type 10 + footer signature in the RLE file.
  const bottom = await readFile(bottomTga);
  expect(bottom.length).toBe(162);
  expect([bottom[1], bottom[2], bottom[16], bottom[17]]).toEqual([0, 2, 24, 0x00]);
  expect(bottom.readUInt16LE(12)).toBe(8);
  expect(bottom.readUInt16LE(14)).toBe(6);
  expect([...bottom.subarray(18, 21)]).toEqual([110, 230, 20]);
  expect([...bottom.subarray(bottom.length - 3)]).toEqual([115, 30, 230]); // last stored = top-right

  const top = await readFile(topTga);
  expect(top.length).toBe(210);
  expect([top[1], top[2], top[16], top[17]]).toEqual([0, 2, 32, 0x28]);
  expect([...top.subarray(18, 22)]).toEqual([10, 30, 20, 0]); // top-left BGRA, alpha 0
  expect([...top.subarray(18 + 7 * 4, 18 + 8 * 4)]).toEqual([115, 30, 230, 255]); // top-right BGRA

  const rle = await readFile(rleTga);
  expect(rle.length).toBe(102);
  expect(rle[2]).toBe(10);
  expect(rle.subarray(rle.length - 18, rle.length - 1).toString('ascii')).toBe('TRUEVISION-XFILE.');

  // Steps quote the real controls; the worked example carries the probe-verified numbers.
  const steps = page.locator('.tgp-steps');
  await expect(steps).toContainText('Choose TGA');
  await expect(steps).toContainText('.tpic');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Convert TGA to PNG');
  await expect(steps).toContainText('texture.png');
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('8 × 6');
  await expect(example).toContainText('162 B');
  await expect(example).toContainText('210 B');
  await expect(example).toContainText('288 B');
  await expect(example).toContainText('342 B');
  await expect(example).toContainText('20, 30, 10');
  await expect(example).toContainText('140, 110, 110, 128');

  // Origin/alpha truths: descriptor followed (bit 5, bit 4 probed), alpha sweep exact incl. hidden RGB.
  const origin = page.locator('section[aria-labelledby="origin-and-alpha"]');
  await expect(origin).toContainText('bit 5');
  await expect(origin).toContainText('20, 30, 10, 0');
  await expect(origin).toContainText('alpha 0');
  await expect(origin.locator('a[href="/image-tools/tga-to-jpg/"]')).toBeVisible();
  await expect(origin.locator('a[href="/image-tools/resize-image/"]')).toBeVisible();

  // RLE honesty: footer-bearing fixture exact, no-footer shape refused and re-save advice (never a blanket RLE claim).
  const rleSection = page.locator('section[aria-labelledby="rle-and-footer"]');
  await expect(rleSection).toContainText('TRUEVISION-XFILE.');
  await expect(rleSection).toContainText('102 B');
  await expect(rleSection).toContainText('170 B');
  await expect(rleSection).toContainText('Only that fixture shape was checked');

  // Limits, identification rules and failure wording live in closed detail until opened.
  const details = page.locator('.tgp-technical');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText(
    'This TGA file uses compression or a pixel depth this tool cannot read. Re-save it as an uncompressed 24-bit or 32-bit TGA and try again.',
  );
  await expect(details).toContainText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(details).toContainText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  );
  await expect(details).toContainText('Check the image settings and try again.');

  // Visible FAQs and structured data align 1:1 (6 generated questions for this pair).
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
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

test('tga-to-png test fixtures run through the real controls: exact pixels from both stored origins, footer RLE, published refusals', async ({ page }) => {
  test.setTimeout(300_000);

  // Bottom-origin 24-bit: stored bottom row first, PNG comes out upright and opaque.
  await page.goto('/image-tools/tga-to-png/');
  await page.locator('input[type=file]').setInputFiles(bottomTga);
  const bottomPng = await convert(page, 'bottom-origin-24.png');
  expect(bottomPng.length).toBe(288);
  await expect(sharp(bottomPng).metadata()).resolves.toMatchObject({ format: 'png', width: 8, height: 6, channels: 3, hasAlpha: false });
  expect(await pixel(bottomPng, 0, 0)).toEqual([20, 30, 10, 255]);
  expect(await pixel(bottomPng, 7, 0)).toEqual([230, 30, 115, 255]);
  expect(await pixel(bottomPng, 0, 5)).toEqual([20, 230, 110, 255]);
  expect(await pixel(bottomPng, 7, 5)).toEqual([230, 230, 215, 255]);
  expect(await pixel(bottomPng, 4, 2)).toEqual([140, 110, 110, 255]);

  // Top-origin 32-bit: stored top row first, alpha sweep and hidden RGB preserved exactly.
  await page.goto('/image-tools/tga-to-png/');
  await page.locator('input[type=file]').setInputFiles(topTga);
  const topPng = await convert(page, 'top-origin-32.png');
  expect(topPng.length).toBe(342);
  await expect(sharp(topPng).metadata()).resolves.toMatchObject({ format: 'png', width: 8, height: 6, channels: 4, hasAlpha: true });
  expect(await pixel(topPng, 0, 0)).toEqual([20, 30, 10, 0]);
  expect(await pixel(topPng, 7, 0)).toEqual([230, 30, 115, 255]);
  expect(await pixel(topPng, 4, 2)).toEqual([140, 110, 110, 128]);
  expect(await pixel(topPng, 3, 3)).toEqual([110, 150, 115, 96]);
  expect(await pixel(topPng, 0, 5)).toEqual([20, 230, 110, 0]);

  // Footer-bearing RLE (type 10): identified by the footer, decoded exactly.
  await page.goto('/image-tools/tga-to-png/');
  await page.locator('input[type=file]').setInputFiles(rleTga);
  const rlePng = await convert(page, 'rle-footer.png');
  expect(rlePng.length).toBe(170);
  await expect(sharp(rlePng).metadata()).resolves.toMatchObject({ format: 'png', width: 8, height: 4, channels: 3, hasAlpha: false });
  expect(await pixel(rlePng, 0, 0)).toEqual([200, 30, 30, 255]);
  expect(await pixel(rlePng, 7, 0)).toEqual([30, 30, 200, 255]);
  expect(await pixel(rlePng, 4, 2)).toEqual([15, 225, 60, 255]);
  expect(await pixel(rlePng, 3, 3)).toEqual([7, 8, 9, 255]);
  expect(await pixel(rlePng, 5, 3)).toEqual([111, 112, 113, 255]);

  // Width-only resize fits proportionally (gradient pixels are resampled, so only the probed
  // dimensions/length are asserted here; the landing claims no exact resized pixels for it).
  await page.goto('/image-tools/tga-to-png/');
  await page.locator('input[type=file]').setInputFiles(bottomTga);
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('4');
  const fitted = await convert(page, 'bottom-origin-24.png');
  expect(fitted.length).toBe(135);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'png', width: 4, height: 3 });

  // The same RLE bytes without the 26-byte footer are refused with the tgaVariant message, no download.
  const rleBytes = await readFile(rleTga);
  const rleNoFooter = rleBytes.subarray(0, rleBytes.length - 26);
  await page.goto('/image-tools/tga-to-png/');
  await page.locator('input[type=file]').setInputFiles({ name: 'rle-no-footer.tga', mimeType: 'image/x-tga', buffer: Buffer.from(rleNoFooter) });
  await page.locator('[data-wb-run], [data-run]').click();
  const variantError = page.getByRole('alert');
  await expect(variantError).toBeVisible({ timeout: 60000 });
  await expect(variantError).toHaveText(
    'This TGA file uses compression or a pixel depth this tool cannot read. Re-save it as an uncompressed 24-bit or 32-bit TGA and try again.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // A footer-bearing header over the 4,096 px side cap is refused with the dimensions message, no download.
  // (The footer identifies the file; the decoded-header cap in readImages refuses it before resizing.)
  await page.goto('/image-tools/tga-to-png/');
  const wide = Buffer.alloc(18 + 4097 * 2 * 3 + 26);
  wide.fill(128, 18, 18 + 4097 * 2 * 3); // pixel bytes only; header stays zero except fields below
  wide[2] = 2; // uncompressed true-colour
  wide.writeUInt16LE(4097, 12);
  wide.writeUInt16LE(2, 14);
  wide[16] = 24;
  wide.write('TRUEVISION-XFILE.', wide.length - 18, 'ascii');
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.tga', mimeType: 'image/x-tga', buffer: wide });
  await page.locator('[data-wb-run], [data-run]').click();
  const wideError = page.getByRole('alert');
  await expect(wideError).toBeVisible({ timeout: 60000 });
  await expect(wideError).toHaveText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // Plain bad bytes named .tga are refused as unreadable, not converted.
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.tga', mimeType: 'image/x-tga', buffer: Buffer.from('not a tga at all, plain text') });
  await page.locator('[data-wb-run], [data-run]').click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 60000 });
  await expect(invalidError).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);
});

test('tga-to-png landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/tga-to-png/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for tga-to-png stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/tga-to-png/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.tgp-section')).toHaveCount(0);
});
