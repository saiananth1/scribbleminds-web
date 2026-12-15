import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-written SVGs, written by .scratch/svg-to-avif-probe/probe.mjs; never served):
// viewbox.svg   — 340 B, no width/height, viewBox 0 0 64 32. Bands (220,36,34), (34,84,220),
//   (36,180,90), yellow top-right quadrant, unpainted (transparent) bottom-right quadrant.
// sized.svg     — 431 B, width 48 height 24 with viewBox 0 0 96 48: attributes win -> 48 x 24.
// widthonly.svg — 419 B, width 48 only with viewBox 0 0 64 32: height from viewBox -> 48 x 32,
//   artwork meet-centred, transparent top/bottom strips.
// text.svg      — 316 B, 64 x 32, black <text>A</text> on white beside a red band.
// linked.svg    — 290 B, 64 x 32, stored green right half + <image href="linked.png"> element.
//
// Probe (ported size logic from rasterizeSvg() in process-image.ts — root width/height,
// missing/percentage -> viewBox width/height, rounded, zero -> 'invalid', >4,096 px/side or
// >12.5 MP -> 'dimensions'; SVG rewritten with computed attrs and rasterized by sharp/librsvg;
// then the repo @imagemagick/magick-wasm x86 PNG path mirroring image-codecs.ts: PNG pinned,
// frameCount 1, autoOrient, ICC->sRGB branch, strip, depth 8, resizeConversion fit-inside,
// AVIF quality = quality ?? 85 with no speed/lossless branch, AVIF write + brand verify):
// viewbox -> 64 x 32, 550 B AVIF, brand 'avif', hasAlpha, opaque deviation max 4 (mean 0.543),
// alpha exact (transparent quadrant alpha 0); sized -> 48 x 24, 503 B, max 1 (mean 0.292);
// widthonly -> 48 x 32, 545 B, max 5 (mean 0.412), letterbox alpha 0 at (6,1); Width 32 ->
// 32 x 16, 567 B; quality 100 -> 512 B, max 1 (mean 0.286), not exact, so no lossless switch.
// text -> 54 dark glyph pixels in both the librsvg raster and the AVIF (exact glyph shapes are
// renderer/font dependent, so the browser test asserts a dark-pixel presence, not coordinates).
// linked -> stored green (36,180,90) at (56,16) with the linked element contributing nothing,
// and the hasRemoteAssets mirror true (the browser attaches the svgRemote notice).
// Browser assertions use a per-channel tolerance of 5, the largest opaque deviation the probe
// measured on any flat fixture at the coded default quality; exact encoded byte counts are not
// asserted (probe measurements, not a promise across runtimes).
//
// Engine note: the SVG itself is drawn in the page (Image + canvas at the computed size) and
// only the resulting PNG reaches the MagickWASM worker, so there is no SVG density/size setting
// in the worker path and native SVG/AVIF support does not gate the result beyond the drawing step.
const viewboxSvg = fileURLToPath(new URL('./fixtures/examples/svg-to-avif/viewbox.svg', import.meta.url));
const sizedSvg = fileURLToPath(new URL('./fixtures/examples/svg-to-avif/sized.svg', import.meta.url));
const widthonlySvg = fileURLToPath(new URL('./fixtures/examples/svg-to-avif/widthonly.svg', import.meta.url));
const textSvg = fileURLToPath(new URL('./fixtures/examples/svg-to-avif/text.svg', import.meta.url));
const linkedSvg = fileURLToPath(new URL('./fixtures/examples/svg-to-avif/linked.svg', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

const INVALID = 'This file could not be read as a supported image. Choose a valid file in one of the listed formats.';

// Mirror of the root-attribute size logic in rasterizeSvg() (process-image.ts): attributes are
// read from the opening <svg> tag only; missing/percentage -> viewBox[2]/[3]; plain number or
// px -> parseFloat; anything else -> undefined -> 0 after rounding fallback in the real code.
function computedSizeMirror(xml: string): { width: number; height: number } {
  const tag = xml.match(/<svg\b[^>]*>/)?.[0] ?? '';
  const attr = (name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`))?.[1] ?? null;
  const viewBox = attr('viewBox')?.trim().split(/[\s,]+/).map(Number);
  const length = (name: string, index: number) => {
    const value = attr(name)?.trim();
    if (!value || /^\d+(?:\.\d+)?%$/.test(value)) return viewBox?.[index];
    return /^\d+(?:\.\d+)?(?:px)?$/.test(value) ? parseFloat(value) : undefined;
  };
  return { width: Math.round(length('width', 2) ?? 0), height: Math.round(length('height', 3) ?? 0) };
}

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Probe-proven tolerance: at the coded default quality the largest per-channel deviation over
// opaque pixels was 4 (viewbox), 5 including the letterboxed widthonly case, 1 (sized); quality
// 100 reached 1. Flat band centres in the browser are therefore asserted within 5 per channel.
const TOL = 5;
async function expectPixelWithin(buffer: Buffer, x: number, y: number, expected: number[]) {
  const got = await pixel(buffer, x, y);
  for (let channel = 0; channel < 4; channel += 1) {
    expect(Math.abs(got[channel] - expected[channel]), `pixel ${x},${y} channel ${channel}: got ${got}, expected ~${expected}`).toBeLessThanOrEqual(TOL);
  }
}

async function darkGlyphPixels(buffer: Buffer): Promise<number> {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let count = 0;
  for (let y = 4; y < 28; y++) {
    for (let x = 18; x < 42; x++) {
      const offset = (y * info.width + x) * info.channels;
      if (data[offset] < 80 && data[offset + 1] < 80 && data[offset + 2] < 80) count += 1;
    }
  }
  return count;
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert SVG to AVIF"; [data-wb-run] is the WorkbenchWorkflow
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

test('svg-to-avif landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/svg-to-avif/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/svg-to-avif\/$/);
  await expect(page.getByRole('heading', { name: 'Convert SVG to AVIF', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'svg-size-drawing', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.sa-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // The private fixtures really are the hand-written SVGs, and the ported size logic computes
  // exactly the raster sizes the probe converted at (attributes win; missing height -> viewBox).
  const fixtures: Array<[string, string, number, { width: number; height: number }]> = [
    ['viewbox.svg', viewboxSvg, 340, { width: 64, height: 32 }],
    ['sized.svg', sizedSvg, 431, { width: 48, height: 24 }],
    ['widthonly.svg', widthonlySvg, 419, { width: 48, height: 32 }],
    ['text.svg', textSvg, 316, { width: 64, height: 32 }],
    ['linked.svg', linkedSvg, 290, { width: 64, height: 32 }],
  ];
  for (const [name, path, bytes, size] of fixtures) {
    const xml = await readFile(path, 'utf8');
    expect(xml.length, `${name} byte length`).toBe(bytes);
    expect(xml, `${name} root element`).toMatch(/<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(computedSizeMirror(xml), `${name} computed size`).toEqual(size);
  }
  const viewboxXml = await readFile(viewboxSvg, 'utf8');
  expect(viewboxXml.match(/<svg\b[^>]*>/)?.[0]).toContain('viewBox="0 0 64 32"');
  expect(viewboxXml.match(/<svg\b[^>]*>/)?.[0]).not.toContain('width=');
  expect(viewboxXml).toContain('fill="rgb(220,36,34)"');
  expect(await readFile(textSvg, 'utf8')).toContain('<text');
  expect(await readFile(linkedSvg, 'utf8')).toContain('href="linked.png"');

  // Steps quote the real controls, including the size-field behaviour and the AVIF defaults.
  const steps = page.locator('.sa-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose SVG');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('after');
  await expect(steps).toContainText('AVIF quality');
  await expect(steps).toContainText('default of 85');
  await expect(steps).toContainText('no speed field');
  await expect(steps).toContainText('no lossless toggle');
  await expect(steps).toContainText('Convert SVG to AVIF');
  await expect(steps).toContainText('logo.avif');

  // Worked examples carry the probe-verified sizes for all three declarations, plus pixels.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('64 × 32');
  await expect(worked).toContainText('550 B AVIF');
  await expect(worked).toContainText('48 × 24');
  await expect(worked).toContainText('503 B');
  await expect(worked).toContainText('48 × 32');
  await expect(worked).toContainText('545 B');
  await expect(worked).toContainText('attributes win over viewBox');
  await expect(worked).toContainText('220, 36, 34, 255');
  await expect(worked).toContainText('35, 85, 220, 255');
  await expect(worked).toContainText('36, 181, 90, 255');
  await expect(worked).toContainText('0, 0, 0, 0');
  await expect(worked).toContainText('largest channel change was 4');
  await expect(worked).toContainText('32 × 16');
  await expect(worked).toContainText('567 B');
  await expect(worked).toContainText('not a lossless switch');
  await expect(page.locator('a[href="/image-tools/svg-to-png/"]').first()).toBeVisible();

  // Size/drawing section: per-side rules, no substitute size, animation removal, linked
  // omission notice, text probe count, DOCTYPE refusal, autoOrient on the drawn PNG.
  const sizing = page.locator('section[aria-labelledby="svg-size-drawing"]');
  await expect(sizing).toContainText('100%');
  await expect(sizing).toContainText('no substitute size');
  await expect(sizing).toContainText('animateTransform');
  await expect(sizing).toContainText('Some linked images, fonts, or styles were omitted. Only artwork stored inside this file was converted.');
  await expect(sizing).toContainText('54 dark glyph pixels');
  await expect(sizing).toContainText('<!DOCTYPE');
  await expect(sizing).toContainText('autoOrient()');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.sa-technical');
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

test('svg-to-avif viewbox fixture runs through the real controls: AVIF brand, viewBox size, pixels within probe tolerance, width fit, quality 100', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/svg-to-avif/');
  await page.locator('input[type=file]').setInputFiles(viewboxSvg);

  // Defaults (size and quality blank): raster at the viewBox size, lossy pixels within tolerance,
  // unpainted quadrant alpha 0 (probe read alpha 0 exactly; asserted within tolerance here).
  const full = await convert(page, 'viewbox.avif');
  expect(full.subarray(8, 12).toString('ascii')).toBe('avif'); // ftyp major brand, as verifyOutput checks
  await expect(sharp(full).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, hasAlpha: true });
  await expectPixelWithin(full, 8, 16, [220, 36, 34, 255]);
  await expectPixelWithin(full, 24, 16, [34, 84, 220, 255]);
  await expectPixelWithin(full, 40, 16, [36, 180, 90, 255]);
  await expectPixelWithin(full, 56, 8, [240, 200, 40, 255]);
  expect((await pixel(full, 56, 24))[3]).toBeLessThanOrEqual(TOL);

  // Quality 100 is wired through the same branch (no lossless switch in code); probe maximum was
  // 1 per channel, asserted here within the same tolerance of 5. Clear it afterwards.
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('100');
  const q100 = await convert(page, 'viewbox.avif');
  expect(q100.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(q100).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, hasAlpha: true });
  await expectPixelWithin(q100, 24, 16, [34, 84, 220, 255]);
  expect((await pixel(q100, 56, 24))[3]).toBeLessThanOrEqual(TOL);
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('');

  // Width only: the drawn 64 x 32 raster is fit proportionally to 32 x 16 px, zones intact.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'viewbox.avif');
  expect(fitted.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 32, height: 16, hasAlpha: true });
  await expectPixelWithin(fitted, 4, 8, [220, 36, 34, 255]);
  await expectPixelWithin(fitted, 12, 8, [34, 84, 220, 255]);
  await expectPixelWithin(fitted, 20, 8, [36, 180, 90, 255]);
  await expectPixelWithin(fitted, 28, 4, [240, 200, 40, 255]);
  expect((await pixel(fitted, 28, 12))[3]).toBeLessThanOrEqual(TOL);
});

test('svg-to-avif sized and width-only fixtures keep their computed raster sizes through the real controls', async ({ page }) => {
  test.setTimeout(300_000);

  // width/height attributes win over the viewBox size: 48 x 24 despite viewBox 96 x 48.
  await page.goto('/image-tools/svg-to-avif/');
  await page.locator('input[type=file]').setInputFiles(sizedSvg);
  const sized = await convert(page, 'sized.avif');
  expect(sized.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(sized).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 48, height: 24 });
  await expectPixelWithin(sized, 6, 12, [220, 36, 34, 255]);
  await expectPixelWithin(sized, 18, 12, [34, 84, 220, 255]);
  await expectPixelWithin(sized, 30, 12, [36, 180, 90, 255]);
  await expectPixelWithin(sized, 42, 6, [240, 200, 40, 255]);
  await expectPixelWithin(sized, 42, 18, [30, 30, 34, 255]);

  // Width only: height comes from the viewBox (32), giving a 48 x 32 raster with the artwork
  // centred and transparent strips at top and bottom (probe alpha 0 at (6,1)).
  await page.goto('/image-tools/svg-to-avif/');
  await page.locator('input[type=file]').setInputFiles(widthonlySvg);
  const widthOnly = await convert(page, 'widthonly.avif');
  expect(widthOnly.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(widthOnly).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 48, height: 32, hasAlpha: true });
  await expectPixelWithin(widthOnly, 6, 16, [220, 36, 34, 255]);
  await expectPixelWithin(widthOnly, 18, 16, [34, 84, 220, 255]);
  await expectPixelWithin(widthOnly, 30, 16, [36, 180, 90, 255]);
  await expectPixelWithin(widthOnly, 42, 10, [240, 200, 40, 255]);
  await expectPixelWithin(widthOnly, 42, 22, [30, 30, 34, 255]);
  expect((await pixel(widthOnly, 6, 1))[3]).toBeLessThanOrEqual(TOL);
  expect((await pixel(widthOnly, 42, 30))[3]).toBeLessThanOrEqual(TOL);
});

test('svg-to-avif text fixture draws glyphs and linked fixture converts stored artwork with the omission notice', async ({ page }) => {
  test.setTimeout(300_000);

  // <text> is drawn as pixels: probe counted 54 dark glyph pixels in raster and AVIF alike;
  // the browser renderer/font may differ, so presence (not exact glyph shape) is asserted.
  await page.goto('/image-tools/svg-to-avif/');
  await page.locator('input[type=file]').setInputFiles(textSvg);
  const text = await convert(page, 'text.avif');
  expect(text.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(text).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32 });
  await expectPixelWithin(text, 8, 16, [220, 36, 34, 255]);
  await expectPixelWithin(text, 60, 16, [255, 255, 255, 255]);
  expect(await darkGlyphPixels(text)).toBeGreaterThanOrEqual(10);

  // Linked <image> artwork is omitted: the stored green right half converts, the svgRemote
  // notice is shown with the result, and no download is blocked.
  await page.goto('/image-tools/svg-to-avif/');
  await page.locator('input[type=file]').setInputFiles(linkedSvg);
  const linked = await convert(page, 'linked.avif');
  expect(linked.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(linked).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32 });
  await expectPixelWithin(linked, 8, 16, [220, 36, 34, 255]);
  await expectPixelWithin(linked, 56, 16, [36, 180, 90, 255]);
  await expect(page.locator('.result-notice')).toContainText(
    'Some linked images, fonts, or styles were omitted. Only artwork stored inside this file was converted.',
  );
});

test('svg-to-avif refusals: bad bytes, non-SVG XML and sizeless SVG named .svg are refused with no download', async ({ page }) => {
  test.setTimeout(180_000);

  // Plain text named .svg never parses as an SVG document and is refused as unreadable.
  await page.goto('/image-tools/svg-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('not an svg file at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(INVALID);
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Well-formed XML whose root is not <svg> in the SVG namespace gets the same refusal.
  await page.goto('/image-tools/svg-to-avif/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'note.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<?xml version="1.0"?><note><to>x</to></note>'),
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(INVALID);
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Genuine PNG bytes named .svg do not parse as SVG and get the same refusal.
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
  await page.goto('/image-tools/svg-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.svg', mimeType: 'image/svg+xml', buffer: png });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(INVALID);
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // An <svg> root with neither width/height nor viewBox computes a zero side: refused, with
  // no substitute default size applied.
  await page.goto('/image-tools/svg-to-avif/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'nosize.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="8" height="8"/></svg>'),
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(INVALID);
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Dropped as UI-unreachable (no live assertion):
  // - running with no file selected cannot be triggered from the tool stage: the run button sits
  //   inside the workspace, which stays hidden until a file is chosen, so the workflow's
  //   minimum-files guard is UI-unreachable here (the landing quotes only reachable refusals).
  await page.goto('/app/svg-to-avif/');
  await expect(runButton(page)).toBeHidden();
});

test('svg-to-avif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/svg-to-avif/');
    await expectPublicGuide(page);
    await expect(page.locator('.sa-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for svg-to-avif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/svg-to-avif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.sa-steps')).toHaveCount(0);
});
