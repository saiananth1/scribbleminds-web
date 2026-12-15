import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-built by .scratch/bmp-to-jpg-probe/probe.mjs, bottom-up rows): a 64 × 32 px
// picture of four 16 px bands — opaque red (220, 36, 34, 255), opaque blue (34, 84, 220, 255),
// half-transparent green (36, 180, 90, 128) and fully transparent (0, 0, 0, 0). bands.bmp is
// the 32-bit version (8,246 bytes); bands24.bmp is the same picture at 24-bit (6,198 bytes,
// no alpha byte, so green decodes opaque and the last band opaque black). Sharp cannot decode
// BMP, so the spec below checks the fixture headers directly; the decoded RGBA values were
// verified in the probe through a Magick PNG intermediate (exact at band centres and edges
// for both the 32-bit INFOHEADER/BI_RGB and BITMAPV4/BI_BITFIELDS encodings probed).
// Test assets only, never served from the landing page.
//
// The probe mirrors src/tools/image/image-codecs.ts with the repo Magick WASM x86 build —
// the same build the worker loads (the package "magick.wasm" export points at dist/x86):
// readImages (format BMP, frameCount 1, ping + read, autoOrient, ICC profile converted to
// the bundled sRGB profile or sRGB assumed, resetPage, strip, depth 8) and the JPG branch
// of prepareOutput (backgroundColor white, alpha removed, quality 92 when blank). Probe
// results: blank size/quality → 64 × 32 px JPG, 372 bytes; Width 32 → 32 × 16 px, 385 bytes;
// JPG quality 75 → 64 × 32 px, 321 bytes. The 24-bit fixture gives a 372-byte JPG too.
// JPEG markers in the probe output: SOF0 (baseline) with sampling byte 0x11 on all three
// components — the code sets no subsampling or progressive option; the encoder default did this.
//
// Pixel tolerances are probe-proven per channel: full-size centres deviate at most 1 from the
// flattened source (blue +1/+1/0, semi-transparent green 145, 216, 172 vs the 145, 217, 172
// alpha-128-over-white blend), fitted-width centres at most 4 (red 216, 39, 33), quality-75
// centres at most 2. Assertions below allow 2 / 6 / 3 respectively. The fully transparent
// centre (56, 16) is asserted exactly white (255, 255, 255): it sits in the middle of a large
// flat block, where the probe showed no JPEG ringing deviation. Byte lengths are asserted
// against the probe because the browser worker runs the same x86 WASM encoder.
const fixture32 = fileURLToPath(new URL('./fixtures/examples/bmp-to-jpg/bands.bmp', import.meta.url));
const fixture24 = fileURLToPath(new URL('./fixtures/examples/bmp-to-jpg/bands24.bmp', import.meta.url));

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

// BrowserWorkflow conversion tools carry [data-run], not [data-wb-run] (see avif-to-gif spec).
async function convert(page: Page, filename: string) {
  await page.locator('[data-wb-run], [data-run]').click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('bmp-to-jpg landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/bmp-to-jpg/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/bmp-to-jpg\/$/);
  await expect(page.getByRole('heading', { name: 'Convert BMP to JPG', level: 1 })).toBeVisible();

  // No downloadable examples in the guide, and none of the banned trust phrases in the visible copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|stays intact|no uploads? required|zero uploads/i,
  );

  // Section shell: section headings focusable, back-to-tool link.
  for (const id of ['convert-steps', 'worked-example', 'flatten-quality', 'bmp-inputs', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Test fixtures: headers carry the claimed dimensions and depths (decoded pixels were
  // probe-verified through Magick, see header comment; sharp has no BMP decoder).
  const bmp32 = await readFile(fixture32);
  expect(bmp32.length).toBe(8246);
  expect(bmp32.subarray(0, 2).toString('ascii')).toBe('BM');
  expect(bmp32.readInt32LE(18)).toBe(64);
  expect(bmp32.readInt32LE(22)).toBe(32);
  expect(bmp32.readUInt16LE(28)).toBe(32);
  const bmp24 = await readFile(fixture24);
  expect(bmp24.length).toBe(6198);
  expect(bmp24.subarray(0, 2).toString('ascii')).toBe('BM');
  expect(bmp24.readInt32LE(18)).toBe(64);
  expect(bmp24.readInt32LE(22)).toBe(32);
  expect(bmp24.readUInt16LE(28)).toBe(24);

  // Steps quote the real controls; the worked example carries the probe-verified numbers.
  const steps = page.locator('.bj-steps');
  await expect(steps).toContainText('Choose BMP');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('JPG quality');
  await expect(steps).toContainText('Convert BMP to JPG');
  await expect(steps).toContainText('photo.jpg');
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('64 × 32');
  await expect(example).toContainText('8,246 B');
  await expect(example).toContainText('372 B');
  await expect(example).toContainText('220, 36, 34');
  await expect(example).toContainText('145, 216, 172');
  await expect(example).toContainText('255, 255, 255');
  await expect(example).toContainText('Width to 32');
  await expect(example).toContainText('385 B');
  await expect(example).toContainText('321 B');

  // Flatten/quality truths: white background with alpha removed, blank quality = 92,
  // lossy honesty, and no sampling/progressive option set in code.
  const flatten = page.locator('section[aria-labelledby="flatten-quality"]');
  await expect(flatten).toContainText('255, 255, 255');
  await expect(flatten).toContainText('Blank quality means 92');
  await expect(flatten).toContainText('no chroma-subsampling');
  await expect(flatten.locator('a[href="/image-tools/bmp-to-png/"]')).toBeVisible();

  // BMP-input truths: 24-bit stays opaque (black band stays black), 32-bit alpha is decoded
  // then flattened for JPG, BM signature required, 8-bit sRGB normalization.
  const inputs = page.locator('section[aria-labelledby="bmp-inputs"]');
  await expect(inputs).toContainText('24-bit');
  await expect(inputs).toContainText('0, 0, 0');
  await expect(inputs).toContainText('8-bit sRGB');
  await expect(inputs.locator('a[href="/image-tools/resize-image/"]')).toBeVisible();

  // Limits and failure wording live in closed detail until opened.
  const details = page.locator('.bj-technical');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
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

test('bmp-to-jpg test fixtures run through the real controls: white flattening at full size, fitted width and typed quality, 24-bit stays opaque, published refusals', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/bmp-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(fixture32);

  // Blank size and quality (92): JPG format and dimensions, centres within 2 per channel,
  // transparent centre exactly white.
  const full = await convert(page, 'bands.jpg');
  expect(full.length).toBe(372);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false, channels: 3 });
  await expectNear(full, 8, 16, [220, 36, 34], 2);
  await expectNear(full, 24, 16, [34, 84, 220], 2);
  await expectNear(full, 40, 16, [145, 217, 172], 2); // alpha-128 green flattened over white
  expect(await pixel(full, 56, 16)).toEqual([255, 255, 255, 255]);

  // Width only: fits proportionally to 32 × 16 px; centres within 6 (probe max deviation 4).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands.jpg');
  expect(fitted.length).toBe(385);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 32, height: 16, hasAlpha: false });
  await expectNear(fitted, 4, 8, [220, 36, 34], 6);
  await expectNear(fitted, 12, 8, [34, 84, 220], 6);
  await expectNear(fitted, 20, 8, [145, 217, 172], 6);
  expect(await pixel(fitted, 28, 8)).toEqual([255, 255, 255, 255]);

  // Typed quality 75 at full size: still lossy JPEG, smaller probe file, centres within 3.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('');
  await page.getByRole('spinbutton', { name: 'JPG quality', exact: true }).fill('75');
  const q75 = await convert(page, 'bands.jpg');
  expect(q75.length).toBe(321);
  await expect(sharp(q75).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false });
  await expectNear(q75, 8, 16, [220, 36, 34], 3);
  await expectNear(q75, 24, 16, [34, 84, 220], 3);
  await expectNear(q75, 40, 16, [145, 217, 172], 3);
  expect(await pixel(q75, 56, 16)).toEqual([255, 255, 255, 255]);

  // The "settings" refusal (Width/Height not a whole number in 1–4,096, quality not in 1–100)
  // is documented in the landing but not replayed live: the sibling conversion specs reach no
  // verified control path for it, so it is dropped here rather than guessed at.

  // The 24-bit fixture has no alpha: green stays opaque and the darkest band stays black,
  // not flattened white.
  await page.goto('/image-tools/bmp-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(fixture24);
  const opaque = await convert(page, 'bands24.jpg');
  expect(opaque.length).toBe(372);
  await expect(sharp(opaque).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false });
  await expectNear(opaque, 8, 16, [220, 36, 34], 2);
  await expectNear(opaque, 40, 16, [36, 180, 90], 2);
  expect(await pixel(opaque, 56, 16)).toEqual([0, 0, 0, 255]);

  // A BMP over the 4,096 px side cap is refused with the published message, no download.
  await page.goto('/image-tools/bmp-to-jpg/');
  const wideWidth = 4097;
  const wideHeight = 4;
  const wideRow = Math.ceil((wideWidth * 3) / 4) * 4;
  const wide = Buffer.alloc(54 + wideRow * wideHeight);
  wide.write('BM', 0, 'ascii');
  wide.writeUInt32LE(wide.length, 2);
  wide.writeUInt32LE(54, 10);
  wide.writeUInt32LE(40, 14);
  wide.writeInt32LE(wideWidth, 18);
  wide.writeInt32LE(wideHeight, 22);
  wide.writeUInt16LE(1, 26);
  wide.writeUInt16LE(24, 28);
  wide.writeUInt32LE(wideRow * wideHeight, 34);
  await page.locator('input[type=file]').setInputFiles({ name: 'too-wide.bmp', mimeType: 'image/bmp', buffer: wide });
  await page.locator('[data-wb-run], [data-run]').click();
  const wideError = page.getByRole('alert');
  await expect(wideError).toBeVisible({ timeout: 60000 });
  await expect(wideError).toHaveText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);

  // Non-BMP bytes named .bmp are refused as unreadable, not converted.
  await page.goto('/image-tools/bmp-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.bmp', mimeType: 'image/bmp', buffer: Buffer.from('not a bmp') });
  await page.locator('[data-wb-run], [data-run]').click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 60000 });
  await expect(invalidError).toHaveText(/could not be read as a supported image/);
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);
});

test('bmp-to-jpg landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/bmp-to-jpg/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for bmp-to-jpg stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/bmp-to-jpg/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bj-section')).toHaveCount(0);
});
