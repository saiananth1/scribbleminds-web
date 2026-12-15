import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-built by .scratch/tga-to-png-probe/probe.mjs and copied byte-identically into
// tests/fixtures/examples/tga-to-webp/; 18-byte little-endian header, BGR(A) pixel bytes, one
// logical 8x6 picture with R=20+30x, G=30+40y, B=10+15x+20y in display coordinates x=0 left,
// y=0 top):
//  - bottom-origin-24.tga (162 B): type 2, 24-bit, descriptor 0x00 (bottom-left, first stored
//    row is the display bottom row), no alpha.
//  - top-origin-32.tga (210 B): type 2, 32-bit, descriptor 0x28 (top-left + 8 alpha bits,
//    first stored row is the display top row), alpha by column 0, 32, 64, 96, 128, 160, 192, 255.
//  - rle-footer.tga (102 B): type 10 RLE 24-bit 8x4 with the 26-byte TGA 2.0 footer; packets
//    (run and raw) stay inside their rows.
// The probe (.scratch/tga-to-webp-probe/probe.mjs) mirrors src/tools/image/image-codecs.ts
// (identifyTga, then readImages with the repo Magick WASM x86 build: frameCount 1, autoOrient,
// sRGB normalization, strip, depth 8; WebP prepareOutput: quality = typed ?? 100, lossless
// define only when quality is undefined, method 3): blank size+quality -> bottom24 WebP 60 B
// (VP8L, 8x6, no alpha, every pixel exact), top32 WebP 74 B (VP8L, 8x6 RGBA; alpha sweep and
// every alpha>0 pixel exact, but the alpha-0 column decodes as 0,0,0,0 — stored RGB under
// fully transparent pixels is not carried by this encode), rle-footer WebP 100 B (VP8L, 8x4,
// exact); width-fit 4 on bottom24 -> 84 B VP8L 4x3. Typed q75 on top32 -> 140 B lossy
// (VP8X+ALPH+VP8): alpha still exact, visible RGB moved by at most 20 units in one channel.
// Typed q100 on top32 -> 204 B lossy (VP8X+ALPH+VP8): alpha exact, visible RGB moved by at
// most 25 — a typed 100 is the lossy encoder, not lossless. The same RLE bytes without the
// footer are not identified (tgaVariant refusal), plain text is invalid, and a footer-bearing
// 4097x2 header passes identification but fails the 4,096 px dimension cap. Equivalence
// limit: the Node mirror does not install the worker's Magick ResourceLimits, so the oversize
// refusal was probed through the mirrored checkDimensions plus the worker's cap settings in
// image-worker.ts. Live replay asserts the probe lengths, chunk tags, dimensions and pixels.
// Browser byte-equality with the Node probe is not assumed beyond those asserted lengths
// (same approach as tga-to-png-landing.spec.ts).
//
// Engine expectation: 'desktop-chromium' asserts strictly — exact pixels, dimensions, lengths
// and refusal wording, with no loosening for engine differences. Decoding and encoding here
// are the bundled Magick WASM worker (image-worker.ts), not a native browser TGA/WebP codec,
// canvas or createImageBitmap, so native codec differences between Chromium and WebKit should
// not change the decoded pixels; the mobile-webkit project runs the same strict assertions
// against the same WASM path. If WebKit ever diverges, that is a defect to surface, not a
// reason to weaken the Chromium expectations.
const fixtureDir = fileURLToPath(new URL('./fixtures/examples/tga-to-webp/', import.meta.url));
const bottomTga = `${fixtureDir}bottom-origin-24.tga`;
const topTga = `${fixtureDir}top-origin-32.tga`;
const rleTga = `${fixtureDir}rle-footer.tga`;

const rgbAt = (x: number, y: number) => [20 + 30 * x, 30 + 40 * y, 10 + 15 * x + 20 * y];
const ALPHAS = [0, 32, 64, 96, 128, 160, 192, 255];
const logical32 = (x: number, y: number) => [...rgbAt(x, y), ALPHAS[x]];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Largest visible-RGB deviation from the logical 32-bit picture, and largest alpha deviation
// over all pixels (alpha-0 pixels excluded from the RGB figure: their RGB does not survive
// even the lossless encode, as documented in the guide).
async function diffs32(buffer: Buffer) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let maxVisibleRgb = 0;
  let maxAlpha = 0;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const offset = (y * info.width + x) * info.channels;
      const got = [...data.subarray(offset, offset + 4)];
      const want = logical32(x, y);
      maxAlpha = Math.max(maxAlpha, Math.abs(got[3] - want[3]));
      if (want[3] > 0) {
        maxVisibleRgb = Math.max(
          maxVisibleRgb,
          Math.abs(got[0] - want[0]),
          Math.abs(got[1] - want[1]),
          Math.abs(got[2] - want[2]),
        );
      }
    }
  }
  return { maxVisibleRgb, maxAlpha };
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

test('tga-to-webp landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/tga-to-webp/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/tga-to-webp\/$/);
  await expect(page.getByRole('heading', { name: 'Convert TGA to WebP', level: 1 })).toBeVisible();

  // No downloadable examples in the guide, and none of the banned trust phrases in the visible copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|stays intact|no uploads? required|zero uploads/i,
  );

  // Section shell: section headings focusable, back-to-tool link.
  for (const id of ['convert-steps', 'worked-example', 'origin-alpha-quality', 'rle-and-footer', 'if-it-fails']) {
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
  const steps = page.locator('.twg-steps');
  await expect(steps).toContainText('Choose TGA');
  await expect(steps).toContainText('.tpic');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('WebP quality');
  await expect(steps).toContainText('Convert TGA to WebP');
  await expect(steps).toContainText('texture.webp');
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('8 × 6');
  await expect(example).toContainText('162 B');
  await expect(example).toContainText('210 B');
  await expect(example).toContainText('60 B');
  await expect(example).toContainText('74 B');
  await expect(example).toContainText('VP8L');
  await expect(example).toContainText('20, 30, 10');
  await expect(example).toContainText('140, 110, 110, 128');
  await expect(example).toContainText('0, 0, 0, 0'); // alpha-0 column: stored RGB not carried

  // Origin/alpha/quality truths: descriptor followed (bits 5 and 4), alpha sweep exact, hidden RGB
  // dropped, blank=VP8L lossless vs any typed quality lossy (typed 100 measured lossy).
  const origin = page.locator('section[aria-labelledby="origin-alpha-quality"]');
  await expect(origin).toContainText('bit 5');
  await expect(origin).toContainText('bit 4');
  await expect(origin).toContainText('alpha 0, 32');
  await expect(origin).toContainText('does not survive');
  await expect(origin).toContainText('204 B');
  await expect(origin).toContainText('up to 25 units');
  await expect(origin).toContainText('up to 20 units');
  await expect(origin.locator('a[href="/image-tools/resize-image/"]')).toBeVisible();

  // RLE honesty: footer-bearing fixture exact, no-footer shape refused and re-save advice (never a blanket RLE claim).
  const rleSection = page.locator('section[aria-labelledby="rle-and-footer"]');
  await expect(rleSection).toContainText('TRUEVISION-XFILE.');
  await expect(rleSection).toContainText('102 B');
  await expect(rleSection).toContainText('100 B');
  await expect(rleSection).toContainText('Only that fixture shape was checked');

  // Limits, identification rules and failure wording live in closed detail until opened.
  const details = page.locator('.twg-technical');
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
  await expect(details).toContainText(
    'The requested image could not be encoded. Try a smaller image or another output format.',
  );
  await expect(details).toContainText(
    'Processing took too long on this device. Try a smaller image or fewer frames.',
  );
  await expect(details).toContainText(
    'The image processor could not start. Reload the page or try a current browser.',
  );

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

test('tga-to-webp test fixtures run through the real controls: VP8L exact pixels from both stored origins, footer RLE, fitted and typed-quality tolerance, published refusals', async ({ page }) => {
  test.setTimeout(300_000);

  // Bottom-origin 24-bit, size and quality blank: lossless VP8L, upright and opaque, every pixel exact.
  await page.goto('/image-tools/tga-to-webp/');
  await page.locator('input[type=file]').setInputFiles(bottomTga);
  const bottomWebp = await convert(page, 'bottom-origin-24.webp');
  expect(bottomWebp.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(bottomWebp.subarray(8, 12).toString('ascii')).toBe('WEBP');
  expect(bottomWebp.subarray(12, 16).toString('ascii')).toBe('VP8L');
  expect(bottomWebp.length).toBe(60);
  await expect(sharp(bottomWebp).metadata()).resolves.toMatchObject({ format: 'webp', width: 8, height: 6, channels: 3, hasAlpha: false });
  expect(await pixel(bottomWebp, 0, 0)).toEqual([20, 30, 10, 255]);
  expect(await pixel(bottomWebp, 7, 0)).toEqual([230, 30, 115, 255]);
  expect(await pixel(bottomWebp, 0, 5)).toEqual([20, 230, 110, 255]);
  expect(await pixel(bottomWebp, 7, 5)).toEqual([230, 230, 215, 255]);
  expect(await pixel(bottomWebp, 4, 2)).toEqual([140, 110, 110, 255]);

  // Top-origin 32-bit, blank: lossless VP8L; alpha sweep and visible pixels exact, but the
  // alpha-0 column decodes as 0,0,0,0 (stored RGB under transparency is not carried).
  await page.goto('/image-tools/tga-to-webp/');
  await page.locator('input[type=file]').setInputFiles(topTga);
  const topWebp = await convert(page, 'top-origin-32.webp');
  expect(topWebp.subarray(12, 16).toString('ascii')).toBe('VP8L');
  expect(topWebp.length).toBe(74);
  await expect(sharp(topWebp).metadata()).resolves.toMatchObject({ format: 'webp', width: 8, height: 6, channels: 4, hasAlpha: true });
  expect(await pixel(topWebp, 0, 0)).toEqual([0, 0, 0, 0]);
  expect(await pixel(topWebp, 7, 0)).toEqual([230, 30, 115, 255]);
  expect(await pixel(topWebp, 4, 2)).toEqual([140, 110, 110, 128]);
  expect(await pixel(topWebp, 3, 3)).toEqual([110, 150, 115, 96]);
  expect(await pixel(topWebp, 0, 5)).toEqual([0, 0, 0, 0]);
  for (let x = 0; x < 8; x++) expect((await pixel(topWebp, x, 2))[3]).toBe(ALPHAS[x]);
  expect(await diffs32(topWebp)).toEqual({ maxVisibleRgb: 0, maxAlpha: 0 });

  // Footer-bearing RLE (type 10): identified by the footer, decoded exactly.
  await page.goto('/image-tools/tga-to-webp/');
  await page.locator('input[type=file]').setInputFiles(rleTga);
  const rleWebp = await convert(page, 'rle-footer.webp');
  expect(rleWebp.subarray(12, 16).toString('ascii')).toBe('VP8L');
  expect(rleWebp.length).toBe(100);
  await expect(sharp(rleWebp).metadata()).resolves.toMatchObject({ format: 'webp', width: 8, height: 4, channels: 3, hasAlpha: false });
  expect(await pixel(rleWebp, 0, 0)).toEqual([200, 30, 30, 255]);
  expect(await pixel(rleWebp, 7, 0)).toEqual([30, 30, 200, 255]);
  expect(await pixel(rleWebp, 4, 2)).toEqual([15, 225, 60, 255]);
  expect(await pixel(rleWebp, 3, 3)).toEqual([7, 8, 9, 255]);
  expect(await pixel(rleWebp, 5, 3)).toEqual([111, 112, 113, 255]);

  // Width-only resize fits proportionally, still lossless (gradient pixels are resampled, so
  // only the probed dimensions/length are asserted here; the landing claims no exact resized pixels for it).
  await page.goto('/image-tools/tga-to-webp/');
  await page.locator('input[type=file]').setInputFiles(bottomTga);
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('4');
  const fitted = await convert(page, 'bottom-origin-24.webp');
  expect(fitted.subarray(12, 16).toString('ascii')).toBe('VP8L');
  expect(fitted.length).toBe(84);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'webp', width: 4, height: 3 });

  // Typed quality 75 on the 32-bit picture: lossy VP8X+ALPH+VP8. Alpha stays exact; visible
  // RGB moves by at most the measured 20 units in one channel (asserted as a tolerance, and
  // > 0 so the encode is provably not the lossless one).
  await page.goto('/image-tools/tga-to-webp/');
  await page.locator('input[type=file]').setInputFiles(topTga);
  await page.getByLabel(/WebP quality/i).fill('75');
  const q75 = await convert(page, 'top-origin-32.webp');
  expect(q75.subarray(12, 16).toString('ascii')).toBe('VP8X');
  expect(q75.includes(Buffer.from('ALPH'))).toBe(true);
  expect(q75.includes(Buffer.from('VP8 '))).toBe(true);
  expect(q75.length).toBe(140);
  await expect(sharp(q75).metadata()).resolves.toMatchObject({ format: 'webp', width: 8, height: 6, hasAlpha: true });
  const q75Diffs = await diffs32(q75);
  expect(q75Diffs.maxAlpha).toBe(0);
  expect(q75Diffs.maxVisibleRgb).toBeGreaterThan(0);
  expect(q75Diffs.maxVisibleRgb).toBeLessThanOrEqual(20);

  // Typed quality 100 is still lossy (the lossless define is set only when quality is undefined):
  // VP8X+ALPH+VP8 again, alpha exact, visible RGB moved by at most the measured 25 units.
  await page.goto('/image-tools/tga-to-webp/');
  await page.locator('input[type=file]').setInputFiles(topTga);
  await page.getByLabel(/WebP quality/i).fill('100');
  const q100 = await convert(page, 'top-origin-32.webp');
  expect(q100.subarray(12, 16).toString('ascii')).toBe('VP8X');
  expect(q100.includes(Buffer.from('VP8L'))).toBe(false);
  expect(q100.length).toBe(204);
  const q100Diffs = await diffs32(q100);
  expect(q100Diffs.maxAlpha).toBe(0);
  expect(q100Diffs.maxVisibleRgb).toBeGreaterThan(0);
  expect(q100Diffs.maxVisibleRgb).toBeLessThanOrEqual(25);

  // The same RLE bytes without the 26-byte footer are refused with the tgaVariant message, no download.
  const rleBytes = await readFile(rleTga);
  const rleNoFooter = rleBytes.subarray(0, rleBytes.length - 26);
  await page.goto('/image-tools/tga-to-webp/');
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
  await page.goto('/image-tools/tga-to-webp/');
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
  await page.goto('/image-tools/tga-to-webp/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.tga', mimeType: 'image/x-tga', buffer: Buffer.from('not a tga at all, plain text') });
  await page.locator('[data-wb-run], [data-run]').click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 60000 });
  await expect(invalidError).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);
});

test('tga-to-webp landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/tga-to-webp/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for tga-to-webp stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/tga-to-webp/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.twg-section')).toHaveCount(0);
});
