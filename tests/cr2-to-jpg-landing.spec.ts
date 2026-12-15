import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: a real Canon EOS 20D CR2 copied unchanged from
// tests/fixtures/image-tools/canon-eos-20d.cr2 — the fixture tests/image-tools.spec.ts
// already uses for its full-size CR2-to-JPG/PNG tests (3522 x 2348 output there too).
// It is 7,489,116 bytes; bytes 0-3 are the TIFF header as stored ("II*\0"), bytes 8-11 are
// "CR\x02\x00", and the little-endian word at offset 12 is 563216, the raw IFD offset.
// A probe TIFF walk (.scratch/cr2-to-jpg-probe/probe.mjs) read IFD0 Make="Canon",
// Model="Canon EOS 20D" with a 1536 x 1024, 251,390-byte JPEG preview strip, IFD1 with a
// 6,162-byte thumbnail, IFD2 at 384 x 256, and IFD3 holding the 6,925,228-byte raw strip.
// Sharp reads this container as a 1536 x 1024 TIFF page (that preview), so the spec checks
// the fixture header directly and lets the live conversion below prove the decoded size.
// Test asset only, never served from the landing page.
//
// The probe mirrors src/tools/image/image-codecs.ts with the repo Magick WASM x86 build —
// the same build the worker loads: readImages (format Cr2, frameCount 1,
// setDefine(Dng, 'use-camera-wb', true), ping + read, autoOrient, ICC-to-sRGB branch or
// sRGB assignment, resetPage, strip, depth 8) and the JPG branch of prepareOutput
// (backgroundColor white via MagickColors.White, alpha removed, quality 92 when blank).
// Probe results: ping 3522 x 2348 (depth 8 at ping, 16 after read, no ICC profile on the
// decoded image, no alpha); blank size/quality -> 3522 x 2348 JPG, 2,891,097 bytes;
// Width 1761 -> 1761 x 1174, 587,633 bytes; JPG quality 75 -> 3522 x 2348, 677,412 bytes.
// JPEG markers in the probe output: SOF0 (baseline); quality 92 sampling 0x11 on all three
// components, quality 75 sampling 0x22/0x11/0x11 — the code sets no subsampling or
// progressive option. The probe JPG held no EXIF/XMP/IPTC bytes and no colour profile.
//
// Pixel tolerances are probe-proven per channel against the probe's decoded PNG: quality 92
// sampled points deviate at most 8 from the decoded values (centre 77, 93, 82 vs decoded
// 84, 95, 76), quality 75 at most 12, and the half-width resize resamples before encoding.
// Live assertions below compare against the probe JPG values themselves with wider margins
// (12 / 16 / 14) so a browser-build rounding difference cannot flake the spec, and byte
// lengths are asserted as ranges around the probe lengths for the same reason. The probe
// read of this fixture took well under a second in Node; the generous timeouts here cover
// first-run worker start-up and slower devices.
const fixture = fileURLToPath(new URL('./fixtures/examples/cr2-to-jpg/canon-eos-20d.cr2', import.meta.url));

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
  await expect(link).toBeVisible({ timeout: 300_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('cr2-to-jpg landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/cr2-to-jpg/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/cr2-to-jpg\/$/);
  await expect(page.getByRole('heading', { name: 'Convert CR2 to JPG', level: 1 })).toBeVisible();

  // No downloadable examples in the guide, and none of the banned trust phrases in the visible copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|stays intact|no uploads? required|zero uploads/i,
  );

  // Section shell: section headings focusable, back-to-tool link.
  for (const id of ['convert-steps', 'worked-example', 'decode-path', 'flatten-quality', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Test fixture: header carries the claimed CR2 signature and raw IFD offset; decoded
  // pixels and dimensions were probe-verified through Magick (see header comment).
  const cr2 = await readFile(fixture);
  expect(cr2.length).toBe(7489116);
  expect(cr2.subarray(0, 4).toString('latin1')).toBe('II*\x00');
  expect(cr2.subarray(8, 12).toString('latin1')).toBe('CR\x02\x00');
  expect(cr2.readUInt32LE(12)).toBe(563216);
  expect(cr2.indexOf('Canon EOS 20D')).toBeGreaterThanOrEqual(0);
  expect(cr2.indexOf('Canon EOS 20D')).toBeLessThan(9728); // IFD0 strip offset in the probe walk

  // Steps quote the real controls; the worked example carries the probe-verified numbers.
  const steps = page.locator('.cj-steps');
  await expect(steps).toContainText('Choose CR2');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('JPG quality');
  await expect(steps).toContainText('Convert CR2 to JPG');
  await expect(steps).toContainText('photo.jpg');
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('Canon EOS 20D');
  await expect(example).toContainText('7,489,116 B');
  await expect(example).toContainText('3522 × 2348');
  await expect(example).toContainText('8,269,656');
  await expect(example).toContainText('2,891,097 B');
  await expect(example).toContainText('84, 95, 76');
  await expect(example).toContainText('77, 93, 82');
  await expect(example).toContainText('1761 × 1174');
  await expect(example).toContainText('587,633 B');
  await expect(example).toContainText('677,412 B');

  // Decode-path truths: CR2 format with one frame and use-camera-wb as the only RAW option,
  // no preview/thumbnail extraction set in code, the fixture's IFD0 preview (1536 x 1024)
  // is far smaller than the 3522 x 2348 decoded output, byte-based identification, and the
  // 8-bit sRGB / strip normalisation with no profile or EXIF in the probe JPG.
  const decode = page.locator('section[aria-labelledby="decode-path"]');
  await expect(decode).toContainText('use-camera-wb');
  await expect(decode).toContainText('1536 × 1024');
  await expect(decode).toContainText('251,390 B');
  await expect(decode).toContainText('6,925,228 B');
  await expect(decode).toContainText('8-bit sRGB');
  await expect(decode.locator('a[href="/image-tools/photo-editor/"]')).toBeVisible();

  // JPG truths: white background with alpha removed set in code (the probe fixture decoded
  // with no alpha, so nothing was composited there), blank quality = 92, lossy honesty,
  // and no sampling/progressive option set in code.
  const flatten = page.locator('section[aria-labelledby="flatten-quality"]');
  await expect(flatten).toContainText('background colour to white');
  await expect(flatten).toContainText('Blank quality means 92');
  await expect(flatten).toContainText('no chroma-subsampling');
  await expect(flatten.locator('a[href="/image-tools/cr2-to-png/"]')).toBeVisible();

  // Limits and failure wording live in closed detail until opened.
  const details = page.locator('.cj-technical');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('canon-eos-20d.jpg');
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

test('cr2-to-jpg test fixture runs through the real controls: full-size decode, fitted width and typed quality, published refusal', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/cr2-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(fixture);

  // Blank size and quality (92): JPEG format at the pinged 3522 x 2348 size — far above the
  // fixture's 1536 x 1024 embedded preview — with sampled pixels near the probe JPG values
  // (probe JPG itself deviated at most 8 per channel from the decoded PNG; margin to 12).
  const full = await convert(page, 'canon-eos-20d.jpg');
  expect(full.length).toBeGreaterThan(2_400_000);
  expect(full.length).toBeLessThan(3_400_000);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 3522, height: 2348, hasAlpha: false, channels: 3 });
  await expectNear(full, 1761, 1174, [77, 93, 82], 12);
  await expectNear(full, 880, 587, [228, 174, 140], 12);
  await expectNear(full, 2641, 1761, [135, 88, 70], 12);
  await expectNear(full, 100, 2247, [201, 156, 101], 12);

  // Width only: fits proportionally to half size, 1761 x 1174; pixels near the probe resized
  // JPG values (margin 14 over the probe's resampled points).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('1761');
  const fitted = await convert(page, 'canon-eos-20d.jpg');
  expect(fitted.length).toBeGreaterThan(440_000);
  expect(fitted.length).toBeLessThan(740_000);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 1761, height: 1174, hasAlpha: false });
  await expectNear(fitted, 880, 587, [78, 91, 84], 14);
  await expectNear(fitted, 440, 293, [226, 173, 133], 14);
  await expectNear(fitted, 1321, 880, [133, 91, 67], 14);

  // Typed quality 75 at full size: still lossy JPEG, much smaller probe file, sampled
  // pixels near the probe quality-75 values (probe deviated at most 12 from decoded; margin 16).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('');
  await page.getByRole('spinbutton', { name: 'JPG quality', exact: true }).fill('75');
  const q75 = await convert(page, 'canon-eos-20d.jpg');
  expect(q75.length).toBeGreaterThan(480_000);
  expect(q75.length).toBeLessThan(900_000);
  await expect(sharp(q75).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 3522, height: 2348, hasAlpha: false });
  await expectNear(q75, 1761, 1174, [75, 94, 88], 16);
  await expectNear(q75, 880, 587, [229, 176, 134], 16);

  // The "settings" refusal (Width/Height not a whole number in 1-4,096, quality not in 1-100)
  // is documented in the landing but not replayed live: the sibling conversion specs reach no
  // verified control path for it, so it is dropped here rather than guessed at.
  //
  // The dimension-cap refusal is likewise documented from the code limits but not replayed:
  // the repo holds no real over-cap CR2 fixture, and a synthetic CR2 must not be fabricated
  // to trigger it. The only real fixture decodes inside the caps (3522 x 2348).

  // Non-CR2 bytes named .cr2 are refused as unreadable, not converted.
  await page.goto('/image-tools/cr2-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.cr2', mimeType: 'image/x-canon-cr2', buffer: Buffer.from('not a cr2') });
  await page.locator('[data-wb-run], [data-run]').click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 300_000 });
  await expect(invalidError).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);
});

test('cr2-to-jpg landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/cr2-to-jpg/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for cr2-to-jpg stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/cr2-to-jpg/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cj-section')).toHaveCount(0);
});
