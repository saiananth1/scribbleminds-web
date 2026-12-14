import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: layers.psd is 48 × 24 px, 908 bytes (8BPS version 1, 4 channels,
// depth 8, RGB color mode). Its saved composite (the image readImages returns
// with frameCount 1) is opaque 220, 35, 35 on the left half and fully
// transparent on the right; the file's one editable layer, L1, holds the
// opposite halves and is discarded. The published layers.jpg beside the
// landing pair is the download this tool produces from it with the quality
// field blank (JPEG quality 92, transparency flattened onto white): 48 × 24 px,
// 320 bytes, pixel (8,12) = 219, 35, 35, 255 and (40,12) = 255, 255, 255, 255.
// Node probes with the repo's magick-wasm x86 (browser variant) build,
// replicating image-codecs.ts readImages (frameCount 1, sRGB normalise, strip,
// depth 8) + prepareOutput for jpg (white background, alpha removed,
// quality = typed ?? 92), gave byte-identical default output to the published
// file; typed quality 80 gave 333 bytes with edge pixel (24,12) =
// 255, 241, 246, 255, and width 24 at the default quality gave 24 × 12 px,
// 344 bytes. Header variants probed against identify(): depth 16, CMYK color
// mode and PSB version 2 all fail the gate (psdVariant message); a header
// width of 4097 throws under the worker limits at ping (dimensions message).
// The browser replays below assert the default byte-for-byte and the typed
// lengths/pixels exactly; refusals replay the probed header gates live.
const fixturePsd = fileURLToPath(new URL('./fixtures/image-tools/layers.psd', import.meta.url));
const publishedPsd = fileURLToPath(new URL('../public/examples/psd-to-jpg/layers.psd', import.meta.url));
const publishedJpg = fileURLToPath(new URL('../public/examples/psd-to-jpg/layers.jpg', import.meta.url));

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * 4;
  return [...data.subarray(offset, offset + 4)];
}

async function convert(page: Page, filename: string) {
  await page.getByRole('button', { name: 'Convert PSD to JPG', exact: true }).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('psd-to-jpg landing shows the composite pair, steps, requirements, JPG-or-PNG decision and failures, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/psd-to-jpg/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/psd-to-jpg\/$/);
  await expect(page.getByRole('heading', { name: 'Convert PSD to JPG', level: 1 })).toBeVisible();

  // Section shell: jump nav, focusable headings, back-to-tool return.
  for (const [id, label] of [
    ['saved-composite', 'Saved composite'],
    ['convert-steps', 'Steps'],
    ['file-requirements', 'File requirements'],
    ['quality-or-png', 'JPG or PNG?'],
    ['if-it-fails', 'If it fails'],
  ] as const) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
    await expect(page.getByRole('link', { name: label, exact: true }).first()).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Composite pair: measured PSD facts beside the downloaded JPG (browsers
  // cannot preview PSD, so the source side is a facts diagram, not an img).
  const result = page.getByRole('img', { name: /produced from layers\.psd/ });
  await expect(result).toHaveAttribute('src', '/examples/psd-to-jpg/layers.jpg');
  await expect.poll(() => result.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(48);
  await expect(page.getByRole('link', { name: 'Download the fixture PSD (908 bytes)' })).toHaveAttribute('href', '/examples/psd-to-jpg/layers.psd');
  await expect(page.getByRole('link', { name: 'Download its JPG from this tool (320 bytes)' })).toHaveAttribute('href', '/examples/psd-to-jpg/layers.jpg');
  await expect(page.locator('section[aria-labelledby="saved-composite"]')).toContainText('48 × 24 px · 908 bytes');
  await expect(page.locator('section[aria-labelledby="saved-composite"]')).toContainText('220, 35, 35');
  await expect(page.locator('section[aria-labelledby="saved-composite"]')).toContainText('320 bytes');

  // The published pair really is the fixture PSD beside its default-quality JPG.
  const psdBytes = await readFile(publishedPsd);
  const jpgBytes = await readFile(publishedJpg);
  expect(psdBytes.equals(await readFile(fixturePsd))).toBe(true);
  expect(psdBytes.length).toBe(908);
  const header = new DataView(psdBytes.buffer, psdBytes.byteOffset, psdBytes.byteLength);
  expect(psdBytes.subarray(0, 4).toString('ascii')).toBe('8BPS');
  expect([header.getUint16(4), header.getUint16(12), header.getUint16(22), header.getUint16(24)]).toEqual([1, 4, 8, 3]);
  expect(jpgBytes.length).toBe(320);
  expect([...jpgBytes.subarray(0, 3)]).toEqual([255, 216, 255]);
  await expect(sharp(jpgBytes).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 48, height: 24, hasAlpha: false });
  expect(await pixel(jpgBytes, 8, 12)).toEqual([219, 35, 35, 255]);
  expect(await pixel(jpgBytes, 40, 12)).toEqual([255, 255, 255, 255]);

  // Steps quote the real controls; requirements carry the verified caps and variant gate.
  const steps = page.locator('.pj-steps');
  await expect(steps).toContainText('Choose PSD');
  await expect(steps).toContainText('JPG quality');
  await expect(steps).toContainText('24 × 12 px');
  await expect(steps).toContainText('Convert PSD to JPG');
  const requirements = page.locator('.pj-rows').first();
  await expect(requirements).toContainText('16 MB');
  await expect(requirements).toContainText('4,096 px');
  await expect(requirements).toContainText('12.5 megapixels');
  await expect(requirements).toContainText('8-bit RGB');
  await expect(requirements).toContainText('Maximize Compatibility');

  // JPG-or-PNG decision carries the measured numbers and the sibling link.
  const decision = page.locator('section[aria-labelledby="quality-or-png"]');
  await expect(decision).toContainText('320 bytes');
  await expect(decision).toContainText('324 bytes');
  await expect(decision).toContainText('333 bytes');
  await expect(decision).toContainText('344 bytes');
  await expect(page.locator('a[href="/image-tools/psd-to-png/"]').first()).toBeVisible();

  // Failure guidance quotes the real refusal wording, including the PSD re-save message.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.');
  await expect(failures).toContainText('This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.');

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

test('psd-to-jpg worked example replays through the real controls: saved composite only, white flatten, typed quality and width fit', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/image-tools/psd-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(fixturePsd);

  // Quality blank (92): byte-for-byte the JPG published beside the composite pair.
  // The red is at the left (saved composite), not the right (layer L1 alone).
  const full = await convert(page, 'layers.jpg');
  expect(full.equals(await readFile(publishedJpg))).toBe(true);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 48, height: 24, hasAlpha: false });
  expect(await pixel(full, 8, 12)).toEqual([219, 35, 35, 255]);
  expect(await pixel(full, 24, 12)).toEqual([255, 255, 255, 255]);
  expect(await pixel(full, 40, 12)).toEqual([255, 255, 255, 255]);

  // Typed quality 80: different bytes at the published length, edge fringe probed in Node.
  await page.getByLabel(/JPG quality/i).fill('80');
  const q80 = await convert(page, 'layers.jpg');
  expect(q80.equals(full)).toBe(false);
  expect(q80.length).toBe(333);
  await expect(sharp(q80).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 48, height: 24, hasAlpha: false });
  expect(await pixel(q80, 24, 12)).toEqual([255, 241, 246, 255]);
  expect(await pixel(q80, 40, 12)).toEqual([255, 255, 255, 255]);

  // Width only (quality cleared back to the default 92): fits proportionally to 24 × 12 px.
  await page.getByLabel(/JPG quality/i).fill('');
  await page.getByLabel(/Width/).fill('24');
  const fitted = await convert(page, 'layers.jpg');
  expect(fitted.length).toBe(344);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 24, height: 12, hasAlpha: false });
  expect(await pixel(fitted, 4, 6)).toEqual([219, 35, 35, 255]);
  expect(await pixel(fitted, 23, 6)).toEqual([255, 255, 255, 255]);
});

test('psd-to-jpg refusals replay the header gates: 16-bit and non-PSD bytes take the re-save message, over-cap width takes the limits message', async ({ page }) => {
  test.setTimeout(240_000);
  const fixture = await readFile(fixturePsd);
  const patched = (mutate: (view: DataView) => void) => {
    const copy = Buffer.from(fixture);
    mutate(new DataView(copy.buffer, copy.byteOffset, copy.byteLength));
    return copy;
  };

  await page.goto('/image-tools/psd-to-jpg/');

  // 16-bit header (depth 16): identify() rejects it before decode, no download.
  await page.locator('input[type=file]').setInputFiles({
    name: 'layers.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: patched((view) => view.setUint16(22, 16)),
  });
  await page.getByRole('button', { name: 'Convert PSD to JPG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  // Non-PSD bytes named .psd: same targeted re-save message, not converted.
  await page.locator('input[type=file]').setInputFiles({
    name: 'notes.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: Buffer.from('not a psd at all'),
  });
  await page.getByRole('button', { name: 'Convert PSD to JPG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();

  // Header width 4097 (over the 4,096 px cap): refused at ping under the worker limits.
  await page.goto('/image-tools/psd-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'layers.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: patched((view) => view.setUint32(18, 4097)),
  });
  await page.getByRole('button', { name: 'Convert PSD to JPG', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  );
  await expect(page.getByRole('link', { name: /Download image/ })).toBeHidden();
});

test('psd-to-jpg landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/psd-to-jpg/');
    await expect(page.locator('.pj-pair')).toBeVisible();
    await expect(page.locator('.pj-stage img').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for psd-to-jpg stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/psd-to-jpg/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pj-pair')).toHaveCount(0);
});
