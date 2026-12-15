import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures: layers.psd is the existing repo PSD (also at tests/fixtures/image-tools/layers.psd):
// 48 x 24 px, 908 bytes, 8BPS version 1, 4 channels, depth 8, RGB color mode (mode 3). Its saved
// composite (the frame readImages returns with frameCount 1) is opaque red 220, 35, 35, 255 on the
// left half and fully transparent 0, 0, 0, 0 on the right; an unbounded Magick read shows frame 0 =
// that composite (label null) and frame 1 = editable layer L1 with the opposite halves, which the
// tool does not export. The published layers.webp beside it is the code-equivalent Node probe output
// (.scratch/psd-to-webp-probe/probe.mjs, repo @imagemagick/magick-wasm x86 build, following
// image-codecs.ts: frameCount 1, sRGB handling, strip, depth 8; WebP prepareOutput with quality blank
// sets quality 100, lossless define true, method 3, and no alpha removal): RIFF/WEBP, VP8L chunk,
// 48 bytes, 48 x 24 px, and every decoded pixel identical to the decoded composite (maximum channel
// difference 0, edge included). Width 24 with quality blank gave 24 x 12 px, 64 bytes in the same
// probe, red centre intact and transparent centre still at alpha 0. Typing quality 75 (lossless off,
// method 3) gave a 144-byte VP8X lossy WebP: alpha unchanged everywhere in the probe, the red
// interior within 3 units per channel, and a maximum channel difference of 33 concentrated on the
// sharp red-to-transparent edge. Header variants probed against identify(): depth 16, CMYK color
// mode and PSB version 2 all fail the gate (psdVariant message); a header width of 4097 throws under
// the worker limits at ping (dimensions message).
//
// Engine note: decoding/encoding here is the MagickWASM worker in image-codecs.ts, so the
// desktop-chromium project asserts byte length and byte equality with the probe WebP strictly.
// Other projects assert header, format, dimensions and pixels, but not the exact encoded byte
// count (recorded in the probe log as the one quantity not proven identical across runtimes),
// so Chromium assertions are never weakened.
const fixturePsd = fileURLToPath(new URL('./fixtures/examples/psd-to-webp/layers.psd', import.meta.url));
const sharedPsd = fileURLToPath(new URL('./fixtures/image-tools/layers.psd', import.meta.url));
const publishedWebp = fileURLToPath(new URL('./fixtures/examples/psd-to-webp/layers.webp', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

async function maxChannelDiff(a: Buffer, b: Buffer) {
  const left = await sharp(a).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const right = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(right.info.width).toBe(left.info.width);
  expect(right.info.height).toBe(left.info.height);
  let max = 0;
  let maxAlpha = 0;
  for (let i = 0; i < left.data.length; i++) {
    const diff = Math.abs(left.data[i] - right.data[i]);
    if (diff > max) max = diff;
    if (i % 4 === 3 && diff > maxAlpha) maxAlpha = diff;
  }
  return { max, maxAlpha };
}

function expectPixelClose(actual: number[], expected: number[], tolerance: number) {
  for (let channel = 0; channel < 4; channel++) {
    expect(Math.abs(actual[channel] - expected[channel]), `channel ${channel}`).toBeLessThanOrEqual(tolerance);
  }
}

// This slug is a BrowserWorkflow tool, so the run button carries [data-run] and the label
// "Convert PSD to WebP"; [data-wb-run] is the WorkbenchWorkflow selector and does not
// exist on this page. The locator therefore accepts either attribute.
function runButton(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

async function convert(page: Page, filename: string) {
  await runButton(page).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('psd-to-webp landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/psd-to-webp/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/psd-to-webp\/$/);
  await expect(page.getByRole('heading', { name: 'Convert PSD to WebP', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'quality-alpha', 'limits-and-failures']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.pw-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // The private fixture pair really is the 908-byte PSD and its 48-byte lossless WebP.
  const psdBytes = await readFile(fixturePsd);
  const webpBytes = await readFile(publishedWebp);
  expect(psdBytes.equals(await readFile(sharedPsd))).toBe(true);
  expect(psdBytes.length).toBe(908);
  const header = new DataView(psdBytes.buffer, psdBytes.byteOffset, psdBytes.byteLength);
  expect(psdBytes.subarray(0, 4).toString('ascii')).toBe('8BPS');
  expect([header.getUint16(4), header.getUint16(12), header.getUint32(14), header.getUint32(18), header.getUint16(22), header.getUint16(24)]).toEqual([1, 4, 24, 48, 8, 3]);

  expect(webpBytes.length).toBe(48);
  expect(webpBytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(webpBytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
  expect(webpBytes.subarray(12, 16).toString('ascii')).toBe('VP8L'); // lossless chunk
  await expect(sharp(webpBytes).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 24, hasAlpha: true });
  expect(await pixel(webpBytes, 8, 12)).toEqual([220, 35, 35, 255]);
  expect(await pixel(webpBytes, 40, 12)).toEqual([0, 0, 0, 0]);
  expect(await pixel(webpBytes, 23, 12)).toEqual([220, 35, 35, 255]); // composite edge, lossless
  expect(await pixel(webpBytes, 24, 12)).toEqual([0, 0, 0, 0]);

  // Steps quote the real controls; blank quality is lossless, any typed value is lossy.
  const steps = page.locator('.pw-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose PSD');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('WebP quality');
  await expect(steps).toContainText('lossless');
  await expect(steps).toContainText('including 100');
  await expect(steps).toContainText('Convert PSD to WebP');
  await expect(steps).toContainText('design.webp');

  // Worked example carries the probe-verified dimensions, bytes, chunks and pixel outcomes.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('908-byte PSD');
  await expect(worked).toContainText('48-byte WebP');
  await expect(worked).toContainText('VP8L');
  await expect(worked).toContainText('L1');
  await expect(worked).toContainText('220, 35, 35, 255');
  await expect(worked).toContainText('0, 0, 0, 0');
  await expect(worked).toContainText('24 × 12');
  await expect(worked).toContainText('64 bytes');
  await expect(worked).toContainText('Quality set to 75');
  await expect(worked).toContainText('144 bytes');
  await expect(worked).toContainText('VP8X');
  await expect(worked).toContainText('up to 33');

  // Quality/alpha section: blank means lossless, typed (even 100) means lossy, alpha kept, PNG sibling.
  const qualityAlpha = page.locator('section[aria-labelledby="quality-alpha"]');
  await expect(qualityAlpha).toContainText('typed 100 is still the lossy encoder');
  await expect(qualityAlpha).toContainText('alpha 0');
  await expect(qualityAlpha).toContainText('8-bit sRGB');
  await expect(page.locator('a[href="/image-tools/psd-to-png/"]').first()).toBeVisible();

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.pw-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('8BPS');
  await expect(details).toContainText('This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.');
  await expect(details).toContainText('This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.');
  await expect(details).toContainText('This file could not be read as a supported image. Choose a valid file in one of the listed formats.');
  await expect(details).toContainText('Check the image settings and try again.');
  await expect(details).toContainText('The requested image could not be encoded. Try a smaller image or another output format.');
  await expect(details).toContainText('Processing took too long on this device. Try a smaller image or fewer frames.');
  await expect(details).toContainText('The image processor could not start. Reload the page or try a current browser.');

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

test('psd-to-webp test fixture runs through the real controls: lossless WebP exact at full size and fitted width, typed quality is lossy within probe tolerance', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  const published = await readFile(publishedWebp);
  await page.goto('/image-tools/psd-to-webp/');
  await page.locator('input[type=file]').setInputFiles(fixturePsd);

  // Defaults (size and quality blank): lossless VP8L, dimensions unchanged, every pixel exact.
  // The red is at the left (saved composite), not the right (layer L1 alone).
  const full = await convert(page, 'layers.webp');
  expect(full.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(full.subarray(8, 12).toString('ascii')).toBe('WEBP');
  expect(full.subarray(12, 16).toString('ascii')).toBe('VP8L');
  if (isChromium) {
    // Strict on Chromium only (see engine note above): exact probe bytes.
    expect(full.length).toBe(48);
    expect(full.equals(published)).toBe(true);
  }
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 24, hasAlpha: true });
  expect(await pixel(full, 8, 12)).toEqual([220, 35, 35, 255]);
  expect(await pixel(full, 40, 12)).toEqual([0, 0, 0, 0]);
  expect(await pixel(full, 23, 12)).toEqual([220, 35, 35, 255]); // composite edge stays exact losslessly
  expect(await pixel(full, 24, 12)).toEqual([0, 0, 0, 0]);
  expect(await maxChannelDiff(published, full)).toEqual({ max: 0, maxAlpha: 0 });

  // Width only (quality still blank): fits proportionally to 24 x 12 px, alpha centres intact.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('24');
  const fitted = await convert(page, 'layers.webp');
  expect(fitted.subarray(12, 16).toString('ascii')).toBe('VP8L');
  if (isChromium) expect(fitted.length).toBe(64);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'webp', width: 24, height: 12, hasAlpha: true });
  expect(await pixel(fitted, 4, 6)).toEqual([220, 35, 35, 255]);
  expect((await pixel(fitted, 23, 6))[3]).toBe(0); // transparent centre: alpha 0

  // Typed quality 75: lossy VP8X. Assert the probe-proven tolerance, not exact lossy bytes:
  // interior within 3 units per channel, alpha unchanged, whole-image maximum channel
  // difference at most 33 (the measured probe maximum, on the red-to-transparent edge).
  // The comparison baseline is the lossless published WebP, itself exact against the composite.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('');
  await page.getByLabel(/WebP quality/i).fill('75');
  const lossy = await convert(page, 'layers.webp');
  expect(lossy.subarray(12, 16).toString('ascii')).toBe('VP8X');
  if (isChromium) expect(lossy.length).toBe(144);
  await expect(sharp(lossy).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 24, hasAlpha: true });
  expectPixelClose(await pixel(lossy, 8, 12), [220, 35, 35, 255], 3);
  expect((await pixel(lossy, 40, 12))[3]).toBe(0);
  const lossyDiff = await maxChannelDiff(published, lossy);
  expect(lossyDiff.maxAlpha).toBe(0);
  expect(lossyDiff.max).toBeLessThanOrEqual(33);
});

test('psd-to-webp refusals: bad bytes and a 16-bit header take the re-save message, over-cap width takes the limits message', async ({ page }) => {
  test.setTimeout(300_000);
  const fixture = await readFile(fixturePsd);
  const patched = (mutate: (view: DataView) => void) => {
    const copy = Buffer.from(fixture);
    mutate(new DataView(copy.buffer, copy.byteOffset, copy.byteLength));
    return copy;
  };

  await page.goto('/image-tools/psd-to-webp/');

  // Non-PSD bytes named .psd: the targeted re-save message, not converted.
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.psd', mimeType: 'image/vnd.adobe.photoshop', buffer: Buffer.from('not a psd at all') });
  await runButton(page).click();
  const invalidError = page.getByRole('alert');
  await expect(invalidError).toBeVisible({ timeout: 120_000 });
  await expect(invalidError).toHaveText(
    'This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.webp/ })).toHaveCount(0);

  // 16-bit header (depth 16): identify() rejects it before decode, same re-save message.
  await page.locator('input[type=file]').setInputFiles({
    name: 'layers.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: patched((view) => view.setUint16(22, 16)),
  });
  await runButton(page).click();
  const variantError = page.getByRole('alert');
  await expect(variantError).toBeVisible({ timeout: 120_000 });
  await expect(variantError).toHaveText(
    'This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.webp/ })).toHaveCount(0);

  // Header width 4097 (over the 4,096 px cap): refused at ping under the worker limits.
  await page.goto('/image-tools/psd-to-webp/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'layers.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: patched((view) => view.setUint32(18, 4097)),
  });
  await runButton(page).click();
  const dimensionsError = page.getByRole('alert');
  await expect(dimensionsError).toBeVisible({ timeout: 120_000 });
  await expect(dimensionsError).toHaveText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.webp/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run
  // button sits inside the generic workspace, which stays hidden until a file is
  // chosen, so the workflow's minimum-files guard is UI-unreachable here and no
  // live no-file assertion is made (the landing quotes only reachable refusals).
  await page.goto('/app/psd-to-webp/');
  await expect(runButton(page)).toBeHidden();
});

test('psd-to-webp landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/psd-to-webp/');
    await expectPublicGuide(page);
    await expect(page.locator('.pw-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for psd-to-webp stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/psd-to-webp/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pw-steps')).toHaveCount(0);
});
