import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture: layers.psd (copied verbatim from tests/fixtures/image-tools/layers.psd into
// tests/fixtures/examples/psd-to-avif/ by .scratch/psd-to-avif-probe/probe.mjs) is 48 × 24 px,
// 908 bytes (8BPS version 1, 4 channels, depth 8, RGB color mode 3). Signed layer count at byte 42
// is -1: one editable layer L1 whose halves are opposite to the saved composite. The coded read
// (PSD pinned, frameCount 1) surfaces only the composite — opaque 220, 35, 35 on the left half,
// fully transparent on the right — while an unpinned diagnostic read returns a second image, L1
// alone (transparent left, red right), proving images[0] on the tool path is the composite.
// Probe (repo @imagemagick/magick-wasm x86 build, mirroring image-codecs.ts: identify 8BPS gate,
// PSD-pinned ping/read with frameCount 1, autoOrient, ICC->sRGB branch (fixture already sRGB, no
// ICC), strip, depth 8, resizeConversion fit-inside, prepareOutput AVIF quality = quality ?? 85
// with no alpha removal, no white background and no speed/lossless define, AVIF write + brand
// verify): default AVIF 515 B, brand 'avif', 48 × 24 px, hasAlpha true; full-image deviation vs
// the PSD-decoded composite max 3 per RGB channel (mean 0.240), alpha exact (max 0). Width 24 ->
// 24 × 12 px, 479 B. Quality 100 -> 482 B, max deviation 1 (mean 0.167); quality 50 -> 507 B,
// max 2 (mean 0.454): quality 100 is not exact on this picture, matching the code (no lossless
// branch for AVIF). Header gates probed against identify(): depth 16, CMYK mode 4 and PSB
// version 2 all fail (psdVariant message); a header width of 4097 throws under the worker limits
// at ping (dimensions message).
// Browser assertions below use a per-channel RGB tolerance of 3, the probe-proven maximum at the
// default quality; alpha is asserted within the same tolerance (0 at the sampled centres), and
// RGB under fully transparent pixels is not asserted. Exact encoded byte counts are not asserted
// (recorded in the probe log as a quantity not proven identical across runtimes), so Chromium
// assertions are never weakened.
//
// Engine note: decoding/encoding is the MagickWASM worker in image-codecs.ts, not native browser
// image decode, so native AVIF/PSD support does not gate the conversion result.
const fixturePsd = fileURLToPath(new URL('./fixtures/examples/psd-to-avif/layers.psd', import.meta.url));
const sourcePsd = fileURLToPath(new URL('./fixtures/image-tools/layers.psd', import.meta.url));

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

// Probe-proven tolerance: at the coded default quality the largest per-channel RGB deviation over
// the whole 48 × 24 picture was 3 and alpha never changed; quality 100 reached 1. Sampled browser
// pixels are therefore asserted within 3 per channel, never exactly.
const TOL = 3;
async function expectPixelWithin(buffer: Buffer, x: number, y: number, expected: number[]) {
  const got = await pixel(buffer, x, y);
  for (let channel = 0; channel < 4; channel += 1) {
    expect(Math.abs(got[channel] - expected[channel]), `pixel ${x},${y} channel ${channel}: got ${got}, expected ~${expected}`).toBeLessThanOrEqual(TOL);
  }
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert PSD to AVIF"; [data-wb-run] is the WorkbenchWorkflow
// selector and does not exist on this page. The locator therefore accepts either attribute,
// leading with [data-wb-run] as requested.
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

test('psd-to-avif landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/psd-to-avif/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/psd-to-avif\/$/);
  await expect(page.getByRole('heading', { name: 'Convert PSD to AVIF', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'psd-composite-alpha', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.pa-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // The private fixture really is the repo layered PSD, header and layer record included.
  const psd = await readFile(fixturePsd);
  expect(psd.equals(await readFile(sourcePsd))).toBe(true);
  expect(psd.length).toBe(908);
  expect(psd.subarray(0, 4).toString('ascii')).toBe('8BPS');
  expect([...psd.subarray(0, 4)]).toEqual([56, 66, 80, 83]);
  const header = new DataView(psd.buffer, psd.byteOffset, psd.byteLength);
  expect(header.getUint16(4)).toBe(1); // version 1 (PSD, not PSB)
  expect(header.getUint16(12)).toBe(4); // channels, alpha included
  expect(header.getUint32(14)).toBe(24); // height
  expect(header.getUint32(18)).toBe(48); // width
  expect(header.getUint16(22)).toBe(8); // depth
  expect(header.getUint16(24)).toBe(3); // RGB colour mode
  expect(header.getUint32(26)).toBe(0); // colour mode data length
  expect(header.getUint32(30)).toBe(0); // image resources length
  expect(header.getUint32(34)).toBe(196); // layer/mask section length
  expect(header.getUint32(38)).toBe(188); // layer info length
  expect(header.getInt16(42)).toBe(-1); // signed count: 1 layer, first extra channel is composite transparency
  expect([header.getInt32(44), header.getInt32(48), header.getInt32(52), header.getInt32(56)]).toEqual([0, 0, 24, 48]); // L1 rect
  expect(header.getUint16(60)).toBe(4); // L1 channel count
  expect([0, 1, 2, 3].map((i) => header.getInt16(62 + i * 6))).toEqual([0, 1, 2, -1]);
  expect(psd.subarray(86, 90).toString('ascii')).toBe('8BIM'); // L1 blend signature

  // Steps quote the real controls, including the AVIF quality default and the missing toggles.
  const steps = page.locator('.pa-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose PSD');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('AVIF quality');
  await expect(steps).toContainText('default of 85');
  await expect(steps).toContainText('no speed field');
  await expect(steps).toContainText('no lossless toggle');
  await expect(steps).toContainText('Convert PSD to AVIF');
  await expect(steps).toContainText('photo.avif');

  // Worked example carries the probe-verified dimensions, bytes, deviation and quality truth.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('48 × 24');
  await expect(worked).toContainText('908 B');
  await expect(worked).toContainText('515 B AVIF');
  await expect(worked).toContainText('220, 35, 35');
  await expect(worked).toContainText('220, 34, 35, 255');
  await expect(worked).toContainText('218, 36, 35, 255');
  await expect(worked).toContainText('0, 0, 0, 0');
  await expect(worked).toContainText('largest channel change was 3');
  await expect(worked).toContainText('24 × 12');
  await expect(worked).toContainText('479 B');
  await expect(worked).toContainText('not a lossless switch');
  await expect(page.locator('a[href="/image-tools/psd-to-png/"]').first()).toBeVisible();

  // Composite section: header gate, composite-not-layer proof, alpha bound, sRGB/strip handling.
  const input = page.locator('section[aria-labelledby="psd-composite-alpha"]');
  await expect(input).toContainText('8BPS');
  await expect(input).toContainText('version 1');
  await expect(input).toContainText('saved composite');
  await expect(input).toContainText('L1');
  await expect(input).toContainText('alpha 0');
  await expect(input).toContainText('autoOrient()');
  await expect(input).toContainText('8-bit sRGB');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.pa-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('default of 85');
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

test('psd-to-avif test fixture runs through the real controls: saved composite only, AVIF brand, dimensions, pixels within probe tolerance, width fit, quality 100', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/psd-to-avif/');
  await page.locator('input[type=file]').setInputFiles(fixturePsd);

  // Defaults (size and quality blank = coded quality 85): the composite, not layer L1 — red is at the
  // left and the right half is transparent, the opposite of L1 alone. Alpha is kept (no white matte).
  const full = await convert(page, 'layers.avif');
  expect(full.subarray(8, 12).toString('ascii')).toBe('avif'); // ftyp major brand, as verifyOutput checks
  await expect(sharp(full).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 48, height: 24, hasAlpha: true });
  await expectPixelWithin(full, 8, 12, [220, 35, 35, 255]);
  await expectPixelWithin(full, 23, 12, [220, 35, 35, 255]);
  await expectPixelWithin(full, 0, 0, [220, 35, 35, 255]);
  // Transparent half: alpha is the claim (probe read alpha 0 exactly, max alpha deviation 0);
  // RGB under alpha 0 is not asserted, as some encoders may rewrite colour that cannot be seen.
  expect((await pixel(full, 40, 12))[3]).toBeLessThanOrEqual(TOL);
  expect((await pixel(full, 47, 23))[3]).toBeLessThanOrEqual(TOL);

  // Quality 100 is wired through the same branch (no lossless switch in code); probe maximum was 1,
  // asserted here within the same tolerance of 3. Clear it afterwards.
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('100');
  const q100 = await convert(page, 'layers.avif');
  expect(q100.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(q100).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 48, height: 24, hasAlpha: true });
  await expectPixelWithin(q100, 8, 12, [220, 35, 35, 255]);
  expect((await pixel(q100, 40, 12))[3]).toBeLessThanOrEqual(TOL);
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('');

  // Width only: fits proportionally to 24 × 12 px, composite zones intact within tolerance.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('24');
  const fitted = await convert(page, 'layers.avif');
  expect(fitted.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 24, height: 12, hasAlpha: true });
  await expectPixelWithin(fitted, 4, 6, [220, 35, 35, 255]);
  expect((await pixel(fitted, 23, 6))[3]).toBeLessThanOrEqual(TOL);
});

test('psd-to-avif refusals replay the header gates: 16-bit and non-PSD bytes take the re-save message, over-cap width takes the limits message', async ({ page }) => {
  test.setTimeout(300_000);
  const fixture = await readFile(fixturePsd);
  const patched = (mutate: (view: DataView) => void) => {
    const copy = Buffer.from(fixture);
    mutate(new DataView(copy.buffer, copy.byteOffset, copy.byteLength));
    return copy;
  };

  await page.goto('/image-tools/psd-to-avif/');

  // 16-bit header (depth 16): identify() rejects it before decode, no download.
  await page.locator('input[type=file]').setInputFiles({
    name: 'layers.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: patched((view) => view.setUint16(22, 16)),
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Non-PSD bytes named .psd: same targeted re-save message, not converted.
  await page.locator('input[type=file]').setInputFiles({
    name: 'notes.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: Buffer.from('not a psd at all'),
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This PSD could not be read. Re-save it as an 8-bit RGB file with Maximize Compatibility enabled, then try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Header width 4097 (over the 4,096 px cap): refused at ping under the worker limits.
  await page.goto('/image-tools/psd-to-avif/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'layers.psd',
    mimeType: 'image/vnd.adobe.photoshop',
    buffer: patched((view) => view.setUint32(18, 4097)),
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Dropped as UI-unreachable (no live assertion):
  // - running with no file selected cannot be triggered from the tool stage: the run button sits
  //   inside the workspace, which stays hidden until a file is chosen, so the workflow's
  //   minimum-files guard is UI-unreachable here (the landing quotes only reachable refusals).
  await page.goto('/app/psd-to-avif/');
  await expect(runButton(page)).toBeHidden();
});

test('psd-to-avif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/psd-to-avif/');
    await expectPublicGuide(page);
    await expect(page.locator('.pa-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for psd-to-avif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/psd-to-avif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pa-steps')).toHaveCount(0);
});
