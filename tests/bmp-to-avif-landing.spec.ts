import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-built by .scratch/bmp-to-avif-probe/probe.mjs, Node Buffer BITMAPINFOHEADER,
// bottom-up rows, BGR(A) order; never served by the landing):
// bands.bmp  — 24-bit uncompressed, 64 × 32 px, 6,198 B. Bands: (220,36,34), (34,84,220),
//   (36,180,90); right band top (240,200,40) / bottom (30,30,34) proves row order.
// alpha32.bmp — 32-bit uncompressed, 64 × 32 px, 8,246 B. Fourth byte as alpha: 255 / 0 / 128 / 255
//   across four bands, sampled RGB (220,36,34), (10,20,30), (36,180,90), (240,200,40).
// Probe (repo @imagemagick/magick-wasm x86 build, mirroring image-codecs.ts: identify 'BM' +
// length > 54, BMP-pinned ping/read, autoOrient, ICC->sRGB branch, strip, depth 8,
// resizeConversion fit-inside, prepareOutput AVIF quality = quality ?? 85 with no speed or lossless
// define, AVIF write + brand verify): default AVIF 368 B, brand 'avif', 64 × 32 px, no alpha;
// full-image deviation vs the BMP max 4 per RGB channel (mean 0.559). Width 32 -> 32 × 16 px, 349 B.
// Quality 100 -> max deviation 1 (mean 0.292); quality 50 -> max 4 (mean 0.713): quality 100 is not
// exact on this picture, matching the code (no lossless branch for AVIF). Alpha fixture -> 530 B AVIF
// with alpha (hasAlpha true), max RGB deviation 2, alpha exact at band centres (0 and 128).
// Browser assertions below use a per-channel tolerance of 4, the probe-proven maximum at the
// default quality; exact encoded byte counts are not asserted (recorded in the probe log as a
// quantity not proven identical across runtimes), so Chromium assertions are never weakened.
//
// Engine note: decoding/encoding is the MagickWASM worker in image-codecs.ts, not native browser
// image decode, so native AVIF/BMP support does not gate the conversion result.
const bandsBmp = fileURLToPath(new URL('./fixtures/examples/bmp-to-avif/bands.bmp', import.meta.url));
const alphaBmp = fileURLToPath(new URL('./fixtures/examples/bmp-to-avif/alpha32.bmp', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

// Both fixtures are positive-height BITMAPINFOHEADER BMPs: first stored row is the bottom row.
function bmpPixel(bytes: Buffer, x: number, y: number): number[] {
  const width = bytes.readInt32LE(18);
  const rawHeight = bytes.readInt32LE(22);
  const height = Math.abs(rawHeight);
  const bpp = bytes.readUInt16LE(28);
  const rowSize = Math.floor((width * bpp + 31) / 32) * 4;
  const storedRow = rawHeight < 0 ? y : height - 1 - y;
  const offset = 54 + storedRow * rowSize + x * (bpp / 8);
  const rgb = [bytes[offset + 2], bytes[offset + 1], bytes[offset]];
  return bpp === 32 ? [...rgb, bytes[offset + 3]] : [...rgb, 255];
}

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Probe-proven tolerance: at the coded default quality the largest per-channel deviation over the
// whole 64 × 32 picture was 4 (24-bit) and 2 RGB / 0 alpha (32-bit alpha fixture); quality 100
// reached 1. Sampled browser pixels are therefore asserted within 4 per channel, never exactly.
const TOL = 4;
async function expectPixelWithin(buffer: Buffer, x: number, y: number, expected: number[]) {
  const got = await pixel(buffer, x, y);
  for (let channel = 0; channel < 4; channel += 1) {
    expect(Math.abs(got[channel] - expected[channel]), `pixel ${x},${y} channel ${channel}: got ${got}, expected ~${expected}`).toBeLessThanOrEqual(TOL);
  }
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert BMP to AVIF"; [data-wb-run] is the WorkbenchWorkflow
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

test('bmp-to-avif landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/bmp-to-avif/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/bmp-to-avif\/$/);
  await expect(page.getByRole('heading', { name: 'Convert BMP to AVIF', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'bmp-input-alpha', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.ba-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // The private 24-bit fixture really is the hand-built 6,198-byte BMP, header and pixels included.
  const bands = await readFile(bandsBmp);
  expect(bands.length).toBe(6_198);
  expect(bands.subarray(0, 2).toString('ascii')).toBe('BM');
  expect(bands.readUInt32LE(10)).toBe(54); // bfOffBits
  expect(bands.readUInt32LE(14)).toBe(40); // BITMAPINFOHEADER
  expect(bands.readInt32LE(18)).toBe(64);
  expect(bands.readInt32LE(22)).toBe(32); // positive height: bottom-up rows
  expect(bands.readUInt16LE(28)).toBe(24);
  expect(bands.readUInt32LE(30)).toBe(0); // BI_RGB uncompressed
  expect(bmpPixel(bands, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(bmpPixel(bands, 24, 16)).toEqual([34, 84, 220, 255]);
  expect(bmpPixel(bands, 40, 16)).toEqual([36, 180, 90, 255]);
  expect(bmpPixel(bands, 56, 8)).toEqual([240, 200, 40, 255]); // top of right band
  expect(bmpPixel(bands, 56, 24)).toEqual([30, 30, 34, 255]); // bottom of right band

  // The private 32-bit fixture carries alpha in its fourth byte.
  const alpha = await readFile(alphaBmp);
  expect(alpha.length).toBe(8_246);
  expect(alpha.readUInt16LE(28)).toBe(32);
  expect(bmpPixel(alpha, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(bmpPixel(alpha, 24, 16)).toEqual([10, 20, 30, 0]);
  expect(bmpPixel(alpha, 40, 16)).toEqual([36, 180, 90, 128]);
  expect(bmpPixel(alpha, 56, 16)).toEqual([240, 200, 40, 255]);

  // Steps quote the real controls, including the AVIF quality default and the missing toggles.
  const steps = page.locator('.ba-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose BMP');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('AVIF quality');
  await expect(steps).toContainText('default of 85');
  await expect(steps).toContainText('no speed field');
  await expect(steps).toContainText('no lossless toggle');
  await expect(steps).toContainText('Convert BMP to AVIF');
  await expect(steps).toContainText('photo.avif');

  // Worked example carries the probe-verified dimensions, bytes, deviation and quality truth.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('64 × 32');
  await expect(worked).toContainText('6,198 B');
  await expect(worked).toContainText('368 B AVIF');
  await expect(worked).toContainText('220, 36, 34');
  await expect(worked).toContainText('35, 85, 220');
  await expect(worked).toContainText('36, 181, 90');
  await expect(worked).toContainText('30, 30, 32');
  await expect(worked).toContainText('largest channel change was 4');
  await expect(worked).toContainText('32 × 16');
  await expect(worked).toContainText('349 B');
  await expect(worked).toContainText('not a lossless switch');
  await expect(page.locator('a[href="/image-tools/bmp-to-png/"]').first()).toBeVisible();

  // BMP input section: BM signature gate, row order vs autoOrient, sRGB/strip, 32-bit alpha probe.
  const input = page.locator('section[aria-labelledby="bmp-input-alpha"]');
  await expect(input).toContainText('over 54 bytes');
  await expect(input).toContainText('autoOrient()');
  await expect(input).toContainText('8-bit sRGB');
  await expect(input).toContainText('alpha 128');
  await expect(input).toContainText('530 B AVIF');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.ba-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('default of 85');
  await expect(details).toContainText('This file could not be read as a supported image. Choose a valid file in one of the listed formats.');
  await expect(details).toContainText('This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.');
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

test('bmp-to-avif test fixture runs through the real controls: AVIF brand, dimensions, pixels within probe tolerance, width fit, quality 100', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/image-tools/bmp-to-avif/');
  await page.locator('input[type=file]').setInputFiles(bandsBmp);

  // Defaults (size and quality blank = coded quality 85): lossy pixels within the probe maximum.
  const full = await convert(page, 'bands.avif');
  expect(full.subarray(8, 12).toString('ascii')).toBe('avif'); // ftyp major brand, as verifyOutput checks
  await expect(sharp(full).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, hasAlpha: false });
  await expectPixelWithin(full, 8, 16, [220, 36, 34, 255]);
  await expectPixelWithin(full, 24, 16, [34, 84, 220, 255]);
  await expectPixelWithin(full, 40, 16, [36, 180, 90, 255]);
  await expectPixelWithin(full, 56, 8, [240, 200, 40, 255]);
  await expectPixelWithin(full, 56, 24, [30, 30, 34, 255]);

  // Quality 100 is wired through the same branch (no lossless switch in code); probe maximum was 1,
  // asserted here within the same tolerance of 4. Clear it afterwards.
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('100');
  const q100 = await convert(page, 'bands.avif');
  expect(q100.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(q100).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32 });
  await expectPixelWithin(q100, 24, 16, [34, 84, 220, 255]);
  await expectPixelWithin(q100, 56, 24, [30, 30, 34, 255]);
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('');

  // Width only: fits proportionally to 32 × 16 px, zones intact within tolerance.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'bands.avif');
  expect(fitted.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 32, height: 16 });
  await expectPixelWithin(fitted, 4, 8, [220, 36, 34, 255]);
  await expectPixelWithin(fitted, 12, 8, [34, 84, 220, 255]);
  await expectPixelWithin(fitted, 20, 8, [36, 180, 90, 255]);
  await expectPixelWithin(fitted, 28, 4, [240, 200, 40, 255]);
  await expectPixelWithin(fitted, 28, 12, [30, 30, 34, 255]);
});

test('bmp-to-avif 32-bit fixture keeps alpha through the real controls', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/image-tools/bmp-to-avif/');
  await page.locator('input[type=file]').setInputFiles(alphaBmp);

  const out = await convert(page, 'alpha32.avif');
  expect(out.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(out).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, hasAlpha: true });
  await expectPixelWithin(out, 8, 16, [220, 36, 34, 255]);
  // Fully transparent band: alpha is the claim (probe read alpha 0 exactly); RGB under alpha 0 is
  // not asserted, as some encoders may rewrite colour that cannot be seen.
  const transparent = await pixel(out, 24, 16);
  expect(transparent[3]).toBeLessThanOrEqual(TOL);
  await expectPixelWithin(out, 40, 16, [36, 180, 90, 128]);
  await expectPixelWithin(out, 56, 16, [240, 200, 40, 255]);
});

test('bmp-to-avif refusals: non-BMP bytes named .bmp are refused with no download', async ({ page }) => {
  test.setTimeout(120_000);

  // Plain text named .bmp fails the 'BM' signature identifier and is refused as unreadable.
  await page.goto('/image-tools/bmp-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.bmp', mimeType: 'image/bmp', buffer: Buffer.from('not a bmp file at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Genuine PNG bytes named .bmp identify as PNG, not the expected BMP, and get the same refusal.
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
  await page.goto('/image-tools/bmp-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.bmp', mimeType: 'image/bmp', buffer: png });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Dropped as UI-unreachable (no live assertion):
  // - the shared 'sequence' refusal can only trigger when non-BMP sequence bytes (avis/acTL
  //   brands) are misnamed .bmp; the input stage accepts only .bmp names/BMP mime types, and the
  //   message text refers to still PNG/AVIF/HEIC images, not to BMP input, so no BMP path reaches it.
  // - running with no file selected cannot be triggered from the tool stage: the run button sits
  //   inside the workspace, which stays hidden until a file is chosen, so the workflow's
  //   minimum-files guard is UI-unreachable here (the landing quotes only reachable refusals).
  await page.goto('/app/bmp-to-avif/');
  await expect(runButton(page)).toBeHidden();
});

test('bmp-to-avif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/bmp-to-avif/');
    await expectPublicGuide(page);
    await expect(page.locator('.ba-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for bmp-to-avif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/bmp-to-avif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ba-steps')).toHaveCount(0);
});
