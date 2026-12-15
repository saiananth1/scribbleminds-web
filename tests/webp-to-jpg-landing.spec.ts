import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (built by .scratch/webp-to-jpg-probe/probe.mjs with sharp): a 64 × 32 px picture of
// four 16 px bands — opaque orange (204, 72, 28, 255), opaque blue (32, 92, 200, 255),
// half-transparent green (28, 160, 84, 128) and fully transparent (0, 0, 0, 0).
//   bands-lossless.webp (80 bytes, VP8L chunk): decodes exactly at the band centres.
//   bands-lossy.webp (184 bytes, VP8X + ALPH + VP8 chunks): lossy VP8; sharp-decoded centres are
//     already shifted — 203, 72, 27 / 32, 92, 199 / 27, 160, 84,128 — before any JPG step.
//   animated.webp (186 bytes, VP8X + ANIM + 2x ANMF, 2 pages): frame 1 is the same bands,
//     frame 2 is solid (196, 32, 140, 255) everywhere.
// Test assets only, never served from the landing page.
//
// The probe mirrors src/tools/image/image-codecs.ts with the repo Magick WASM x86 build —
// the same build the worker loads: identify (RIFF at 0-3, WEBP at 8-11), readImages for WebP
// (animated, so frameCount unset; ping + read validation; coalesce() for multi-frame input;
// autoOrient, ICC profile converted to the bundled sRGB profile or sRGB assumed, resetPage,
// strip, depth 8) and the still branch of convert() for JPG (images[0] only, resize on
// images[0], backgroundColor white, alpha removed, quality 92 when blank, FF D8 FF verify).
// Probe results: lossless blank → 64 × 32 px JPG, 370 bytes; Width 32 → 32 × 16 px, 378 bytes;
// JPG quality 75 → 64 × 32 px, 322 bytes; lossy blank → 64 × 32 px, 537 bytes; animated blank →
// 370 bytes, byte-identical to the lossless static export (first frame only). JPEG markers in
// the probe output: SOF0 (baseline) — default quality sampling 0x11 on all three components,
// quality 75 sampling 0x22 on luma — the code sets no subsampling or progressive option.
//
// Pixel tolerances are probe-proven per channel: full-size lossless centres deviate at most 1
// from the flattened source (orange 204, 71, 28; blue 31, 92, 199; green flattened exactly
// 141, 207, 169), fitted-width centres at most 3, quality-75 centres at most 1 (its whole-picture
// worst deviation reached 48 at edges, which these centre assertions do not claim). Assertions
// below allow 2 / 6 / 3 respectively. For the lossy fixture the probe JPG centres stay within 2
// of the sharp-decoded lossy source flattened over white (tolerance 4 below). The fully
// transparent centre (56, 16) is asserted exactly white (255, 255, 255) in every case: it sits
// in the middle of a large flat block, where the probe showed no JPEG deviation. Byte lengths
// are asserted against the probe because the browser worker runs the same x86 WASM encoder,
// and the animated download is asserted byte-identical to the static lossless download, as the
// probe showed (first displayed frame only). Frame-2 absence is asserted directly: every pixel
// of the animated download is more than 100 (summed channels) from the frame-2 solid colour
// (196, 32, 140); the probe minimum was 159.
const losslessFixture = fileURLToPath(new URL('./fixtures/examples/webp-to-jpg/bands-lossless.webp', import.meta.url));
const lossyFixture = fileURLToPath(new URL('./fixtures/examples/webp-to-jpg/bands-lossy.webp', import.meta.url));
const animatedFixture = fileURLToPath(new URL('./fixtures/examples/webp-to-jpg/animated.webp', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

async function expectNear(buffer: Buffer, x: number, y: number, expected: readonly number[], tol: number) {
  const actual = await pixel(buffer, x, y);
  for (let channel = 0; channel < 3; channel += 1) {
    expect(Math.abs(actual[channel] - expected[channel]), `pixel (${x}, ${y}) channel ${channel}`).toBeLessThanOrEqual(tol);
  }
}

// BrowserWorkflow conversion tools carry [data-run], not [data-wb-run] (see bmp-to-jpg spec).
async function convert(page: Page, filename: string) {
  await page.locator('[data-wb-run], [data-run]').click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('webp-to-jpg landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/webp-to-jpg/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/webp-to-jpg\/$/);
  await expect(page.getByRole('heading', { name: 'Convert WebP to JPG', level: 1 })).toBeVisible();

  // No downloadable examples in the guide, and none of the banned trust phrases in the visible copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|stays intact|no uploads? required|zero uploads/i,
  );

  // Section shell: section headings focusable, back-to-tool link.
  for (const id of ['convert-steps', 'animation-truth', 'worked-example', 'flatten-quality', 'webp-inputs', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Test fixtures: RIFF/WEBP signatures, chunk shapes and claimed dimensions; sharp decodes the
  // WebP fixtures directly (lossless exact at centres, lossy already shifted, animated 2 pages).
  const lossless = await readFile(losslessFixture);
  expect(lossless.length).toBe(80);
  expect(lossless.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(lossless.subarray(8, 12).toString('ascii')).toBe('WEBP');
  expect(lossless.subarray(12, 16).toString('ascii')).toBe('VP8L');
  await expect(sharp(lossless).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expect(await pixel(lossless, 8, 16)).toEqual([204, 72, 28, 255]);
  expect(await pixel(lossless, 24, 16)).toEqual([32, 92, 200, 255]);
  expect(await pixel(lossless, 40, 16)).toEqual([28, 160, 84, 128]);
  expect(await pixel(lossless, 56, 16)).toEqual([0, 0, 0, 0]);

  const lossy = await readFile(lossyFixture);
  expect(lossy.length).toBe(184);
  expect(lossy.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(lossy.subarray(8, 12).toString('ascii')).toBe('WEBP');
  expect(lossy.includes(Buffer.from('VP8X'))).toBe(true);
  expect(lossy.includes(Buffer.from('ALPH'))).toBe(true);
  expect(lossy.includes(Buffer.from('VP8 '))).toBe(true);
  await expect(sharp(lossy).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  // Lossy VP8 decode is already shifted relative to the lossless values (probe-verified).
  expect(await pixel(lossy, 8, 16)).toEqual([203, 72, 27, 255]);
  expect(await pixel(lossy, 24, 16)).toEqual([32, 92, 199, 255]);
  expect(await pixel(lossy, 40, 16)).toEqual([27, 160, 84, 128]);
  expect(await pixel(lossy, 56, 16)).toEqual([0, 0, 0, 0]);

  const animated = await readFile(animatedFixture);
  expect(animated.length).toBe(186);
  expect(animated.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(animated.subarray(8, 12).toString('ascii')).toBe('WEBP');
  expect(animated.includes(Buffer.from('ANIM'))).toBe(true);
  expect(animated.toString('latin1').split('ANMF').length - 1).toBe(2);
  const animatedMeta = await sharp(animated).metadata();
  expect(animatedMeta.pages).toBe(2);
  expect(animatedMeta).toMatchObject({ format: 'webp', width: 64, height: 32 });
  const frame1 = await sharp(animated, { page: 0 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const frame2 = await sharp(animated, { page: 1 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o1 = (16 * frame1.info.width + 8) * frame1.info.channels;
  expect([...frame1.data.subarray(o1, o1 + 4)]).toEqual([204, 72, 28, 255]);
  const o2 = (16 * frame2.info.width + 8) * frame2.info.channels;
  expect([...frame2.data.subarray(o2, o2 + 4)]).toEqual([196, 32, 140, 255]);

  // Steps quote the real controls; the worked example carries the probe-verified numbers.
  const steps = page.locator('.wj-steps');
  await expect(steps).toContainText('Choose WebP');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('JPG quality');
  await expect(steps).toContainText('Convert WebP to JPG');
  await expect(steps).toContainText('photo.jpg');

  // Animation truth: first displayed frame only, frame-2 colour absent, byte-identical to the
  // static lossless export, resize sizes the first frame, whole animation must pass the caps.
  const animation = page.locator('section[aria-labelledby="animation-truth"]');
  await expect(animation).toContainText('first displayed frame');
  await expect(animation).toContainText('186');
  await expect(animation).toContainText('196, 32, 140');
  await expect(animation).toContainText('byte-identical');
  await expect(animation).toContainText('159');
  await expect(animation).toContainText('Width set to 32');
  await expect(animation).toContainText('378 B');
  await expect(animation.locator('a[href="/image-tools/webp-to-gif/"]')).toBeVisible();

  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('64 × 32');
  await expect(example).toContainText('80 B');
  await expect(example).toContainText('370 B');
  await expect(example).toContainText('204, 72, 28');
  await expect(example).toContainText('141, 207, 169');
  await expect(example).toContainText('255, 255, 255');
  await expect(example).toContainText('Width to 32');
  await expect(example).toContainText('378 B');
  await expect(example).toContainText('322 B');
  await expect(example).toContainText('VP8L');

  // Flatten/quality truths: white background with alpha removed, blank quality = 92,
  // lossy honesty including the already-shifted lossy VP8 source, no sampling/progressive option.
  const flatten = page.locator('section[aria-labelledby="flatten-quality"]');
  await expect(flatten).toContainText('255, 255, 255');
  await expect(flatten).toContainText('Blank quality means 92');
  await expect(flatten).toContainText('203, 72, 27');
  await expect(flatten).toContainText('no chroma-subsampling');
  await expect(flatten.locator('a[href="/image-tools/webp-to-png/"]')).toBeVisible();

  // WebP-input truths: RIFF/WEBP signature required, VP8/VP8L/VP8X shapes read, 8-bit sRGB
  // normalization, animation metadata dropped with the still export.
  const inputs = page.locator('section[aria-labelledby="webp-inputs"]');
  await expect(inputs).toContainText('RIFF');
  await expect(inputs).toContainText('VP8L');
  await expect(inputs).toContainText('VP8X');
  await expect(inputs).toContainText('8-bit sRGB');
  await expect(inputs.locator('a[href="/image-tools/resize-image/"]')).toBeVisible();

  // Limits and failure wording live in closed detail until opened.
  const details = page.locator('.wj-technical');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('48 frames');
  await expect(details).toContainText('12 million pixels');
  await expect(details).toContainText('photo.jpg');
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

test('webp-to-jpg test fixtures run through the real controls: lossless flattening at full size, fitted width and typed quality, lossy VP8 source, animated first frame only, published refusals', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/webp-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(losslessFixture);

  // Blank size and quality (92): JPEG SOI, dimensions, centres within 2 per channel,
  // transparent centre exactly white.
  const full = await convert(page, 'bands-lossless.jpg');
  expect(full.length).toBe(370);
  expect([...full.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false, channels: 3 });
  await expectNear(full, 8, 16, [204, 72, 28], 2);
  await expectNear(full, 24, 16, [32, 92, 200], 2);
  await expectNear(full, 40, 16, [141, 207, 169], 2); // alpha-128 green flattened over white
  expect(await pixel(full, 56, 16)).toEqual([255, 255, 255, 255]);

  // Width only: fits proportionally to 32 × 16 px; centres within 6 (probe max deviation 3).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands-lossless.jpg');
  expect(fitted.length).toBe(378);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 32, height: 16, hasAlpha: false });
  await expectNear(fitted, 4, 8, [204, 72, 28], 6);
  await expectNear(fitted, 12, 8, [32, 92, 200], 6);
  await expectNear(fitted, 20, 8, [141, 207, 169], 6);
  expect(await pixel(fitted, 28, 8)).toEqual([255, 255, 255, 255]);

  // Typed quality 75 at full size: still lossy JPEG, smaller probe file, centres within 3.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('');
  await page.getByRole('spinbutton', { name: 'JPG quality', exact: true }).fill('75');
  const q75 = await convert(page, 'bands-lossless.jpg');
  expect(q75.length).toBe(322);
  await expect(sharp(q75).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false });
  await expectNear(q75, 8, 16, [204, 72, 28], 3);
  await expectNear(q75, 24, 16, [32, 92, 200], 3);
  await expectNear(q75, 40, 16, [141, 207, 169], 3);
  expect(await pixel(q75, 56, 16)).toEqual([255, 255, 255, 255]);

  // The lossy VP8 fixture: JPG centres stay within 4 of the sharp-decoded lossy source flattened
  // over white (probe max centre deviation 2), and the transparent centre is exactly white.
  await page.goto('/image-tools/webp-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(lossyFixture);
  const lossyOut = await convert(page, 'bands-lossy.jpg');
  expect(lossyOut.length).toBe(537);
  expect([...lossyOut.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  await expect(sharp(lossyOut).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false });
  await expectNear(lossyOut, 8, 16, [203, 72, 27], 4); // lossy-decoded orange, not the lossless value
  await expectNear(lossyOut, 24, 16, [32, 92, 199], 4);
  await expectNear(lossyOut, 40, 16, [141, 207, 169], 4); // (27, 160, 84, 128) flattened over white
  expect(await pixel(lossyOut, 56, 16)).toEqual([255, 255, 255, 255]);

  // The animated fixture: the download is the first displayed frame — byte-identical to the
  // static lossless export — and no pixel is near the second frame's solid colour.
  await page.goto('/image-tools/webp-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(animatedFixture);
  const animatedOut = await convert(page, 'animated.jpg');
  expect(animatedOut.length).toBe(370);
  expect([...animatedOut.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  await expect(sharp(animatedOut).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false });
  expect(animatedOut.equals(full)).toBe(true); // probe: animated export == first-frame export
  await expectNear(animatedOut, 8, 16, [204, 72, 28], 2);
  await expectNear(animatedOut, 24, 16, [32, 92, 200], 2);
  await expectNear(animatedOut, 40, 16, [141, 207, 169], 2);
  expect(await pixel(animatedOut, 56, 16)).toEqual([255, 255, 255, 255]);
  const raw = await sharp(animatedOut).raw().toBuffer({ resolveWithObject: true });
  let minFrame2Distance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < raw.data.length; i += 3) {
    const distance =
      Math.abs(raw.data[i] - 196) + Math.abs(raw.data[i + 1] - 32) + Math.abs(raw.data[i + 2] - 140);
    if (distance < minFrame2Distance) minFrame2Distance = distance;
  }
  expect(minFrame2Distance).toBeGreaterThan(100); // probe minimum was 159

  // Non-WebP bytes named .webp are refused as unreadable, not converted.
  await page.goto('/image-tools/webp-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.webp', mimeType: 'image/webp', buffer: Buffer.from('not a webp') });
  await page.locator('[data-wb-run], [data-run]').click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 60000 });
  await expect(invalidError).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // RIFF/WEBP bytes with a bogus VP8 chunk pass identification but fail decode, same refusal.
  await page.goto('/image-tools/webp-to-jpg/');
  const fake = Buffer.alloc(32);
  fake.write('RIFF', 0, 'ascii');
  fake.write('WEBP', 8, 'ascii');
  fake.write('VP8 ', 12, 'ascii');
  fake.writeUInt32LE(12, 16);
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.webp', mimeType: 'image/webp', buffer: fake });
  await page.locator('[data-wb-run], [data-run]').click();
  const fakeError = page.getByRole('alert');
  await expect(fakeError).toBeVisible({ timeout: 60000 });
  await expect(fakeError).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);
});

test('webp-to-jpg landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/webp-to-jpg/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for webp-to-jpg stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/webp-to-jpg/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.wj-section')).toHaveCount(0);
});
