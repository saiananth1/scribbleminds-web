import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: tests/fixtures/examples/cr2-to-png/canon-eos-20d.cr2, copied byte-identical from the
// existing repo fixture tests/fixtures/image-tools/canon-eos-20d.cr2 — a real full-size Canon
// EOS 20D CR2 (CC0 sample from raw.pixls.us, per docs/research/browser-image-verification.md),
// 7,489,116 bytes, SHA-256 db78660d48589130d99e0bc621424851eb0f84df052634fb5bc89c7a02fe7033,
// little-endian TIFF header with bytes CR\x02\x00 at offset 8. No CR2 bytes were invented.
// It is a test asset only, never served from the landing page.
//
// The probe (.scratch/cr2-to-png-probe/probe.mjs) mirrors the processor in
// src/tools/image/image-codecs.ts with the repo Magick WASM x86 build (format CR2, frameCount 1,
// setDefine(DNG, 'use-camera-wb', true) as coded, ping+read, autoOrient, ICC-or-sRGB handling,
// strip, depth 8; convert to PNG with no resize at blank size): 3,522 × 2,348 px PNG,
// 13,312,843 bytes; Width 1200 → 1,200 × 800 px PNG, 1,472,744 bytes. The probe also showed the
// coded output is byte-identical with no define and with the define registered under CR2, so no
// pixel effect is claimed for the define, and that the embedded 1,536 × 1024 JPEG preview
// (centre pixel 47, 62, 55, 255) differs from the developed output (centre 84, 95, 76, 255 at
// 3,522 × 2,348) — full-size development, not preview extraction. Browser byte-equality (hash)
// with the Node probe is not asserted; the live replay asserts probe lengths, format, dimensions
// and exact sampled pixels (same approach as avif-to-png-landing.spec.ts).
//
// Engine expectation: 'desktop-chromium' asserts strictly — exact pixels, dimensions, lengths
// and refusal wording, with no loosening for engine differences. Decoding here is the bundled
// Magick WASM worker (image-worker.ts), not a native browser CR2 decoder, createImageBitmap or
// canvas, so native decoder support differences between Chromium and WebKit should not change
// the developed pixels; the mobile-webkit project runs the same strict assertions against the
// same WASM path. If WebKit ever diverges, that is a defect to surface, not a reason to weaken
// the Chromium expectations.
const fixtureCr2 = fileURLToPath(new URL('./fixtures/examples/cr2-to-png/canon-eos-20d.cr2', import.meta.url));

async function decoded(buffer: Buffer) {
  return sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
}

function at(image: Awaited<ReturnType<typeof decoded>>, x: number, y: number) {
  const offset = (y * image.info.width + x) * image.info.channels;
  return [...image.data.subarray(offset, offset + 4)];
}

// BrowserWorkflow conversion tools carry [data-run], not [data-wb-run] (see avif-to-png spec).
// RAW development is slow, but the worker stops at its coded 35-second limit, so 60 s is ample
// for the link (or the alert) to appear; the test timeout below is much larger.
async function convert(page: Page, filename: string) {
  await page.locator('[data-wb-run], [data-run]').click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('cr2-to-png landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/cr2-to-png/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/cr2-to-png\/$/);
  await expect(page.getByRole('heading', { name: 'Convert CR2 to PNG', level: 1 })).toBeVisible();

  // No downloadable examples in the guide, and none of the banned trust phrases in the visible copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|stays intact|no uploads? required|zero uploads/i,
  );

  // Section shell: section headings focusable, back-to-tool link.
  for (const id of ['convert-steps', 'worked-example', 'developed-color', 'caps-and-variants', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The test fixture itself: real CR2 bytes, TIFF header + CR\x02\x00 at offset 8, known hash.
  const fixture = await readFile(fixtureCr2);
  expect(fixture.length).toBe(7489116);
  expect(createHash('sha256').update(fixture).digest('hex')).toBe(
    'db78660d48589130d99e0bc621424851eb0f84df052634fb5bc89c7a02fe7033',
  );
  expect([...fixture.subarray(0, 4)]).toEqual([73, 73, 42, 0]); // "II*\0" little-endian TIFF
  expect([...fixture.subarray(8, 12)]).toEqual([67, 82, 2, 0]); // "CR\x02\x00"

  // Steps quote the real controls; the worked example carries the probe-verified numbers.
  const steps = page.locator('.cr-steps');
  await expect(steps).toContainText('Choose CR2');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Convert CR2 to PNG');
  await expect(steps).toContainText('photo.png');
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('7,489,116 B');
  await expect(example).toContainText('3,522 × 2,348');
  await expect(example).toContainText('13,312,843 B');
  await expect(example).toContainText('84, 95, 76, 255');
  await expect(example).toContainText('224, 172, 138, 255');
  await expect(example).toContainText('1,472,744 B');
  await expect(example).toContainText('76, 92, 83, 255');
  await expect(example).toContainText('1,536 × 1,024');
  await expect(example).toContainText('47, 62, 55, 255');

  // Development truths: 8-bit sRGB, opaque, orientation applied, JPG sibling linked.
  const developed = page.locator('section[aria-labelledby="developed-color"]');
  await expect(developed).toContainText('8-bit sRGB');
  await expect(developed).toContainText('opaque');
  await expect(developed).toContainText('orientation');
  await expect(developed.locator('a[href="/image-tools/cr2-to-jpg/"]')).toBeVisible();

  // Caps honesty: oversize developments refuse before resizing, and there is no preview fallback.
  const caps = page.locator('section[aria-labelledby="caps-and-variants"]');
  await expect(caps).toContainText('4,096 px');
  await expect(caps).toContainText('12.5 megapixels');
  await expect(caps).toContainText('before any Width or Height resizing');
  await expect(caps).toContainText('no preview fallback');

  // Limits, coded read settings and failure wording live in closed detail until opened.
  const details = page.locator('.cr-technical');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('use-camera-wb');
  await expect(details).toContainText('byte-identical');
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

test('cr2-to-png test fixture runs through the real controls: full-size development, fitted width, published refusal', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/cr2-to-png/');
  await page.locator('input[type=file]').setInputFiles(fixtureCr2);

  // Blank size: developed dimensions unchanged from the sensor data; sampled pixels exact.
  const full = await convert(page, 'canon-eos-20d.png');
  expect(full.length).toBe(13312843);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'png', width: 3522, height: 2348, hasAlpha: false });
  const fullRaw = await decoded(full);
  expect(at(fullRaw, 1761, 1174)).toEqual([84, 95, 76, 255]);
  expect(at(fullRaw, 881, 587)).toEqual([224, 172, 138, 255]);
  expect(at(fullRaw, 2641, 1761)).toEqual([134, 88, 67, 255]);

  // Width only: fits proportionally to 1,200 × 800 px; corresponding samples are the probe's
  // Lanczos-resampled values, not the full-size pixels.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('1200');
  const fitted = await convert(page, 'canon-eos-20d.png');
  expect(fitted.length).toBe(1472744);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'png', width: 1200, height: 800, hasAlpha: false });
  const fittedRaw = await decoded(fitted);
  expect(at(fittedRaw, 600, 400)).toEqual([76, 92, 83, 255]);
  expect(at(fittedRaw, 300, 200)).toEqual([227, 171, 132, 255]);
  expect(at(fittedRaw, 900, 600)).toEqual([132, 93, 61, 255]);

  // The dimension and "settings" refusals are documented in the landing from code
  // (validateFrames/checkDimensions and optionalDimension in image-codecs.ts) but not replayed
  // live: no oversize CR2 fixture exists in this repo and none is fabricated here, and the
  // sibling conversion specs reach no verified control path for the settings refusal.

  // Non-CR2 bytes named .cr2 are refused as unreadable, not converted.
  await page.goto('/image-tools/cr2-to-png/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.cr2', mimeType: 'image/x-canon-cr2', buffer: Buffer.from('not a cr2, plain text bytes') });
  await page.locator('[data-wb-run], [data-run]').click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 60000 });
  await expect(invalidError).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toHaveCount(0);
});

test('cr2-to-png landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/cr2-to-png/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for cr2-to-png stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/cr2-to-png/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cr-section')).toHaveCount(0);
});
