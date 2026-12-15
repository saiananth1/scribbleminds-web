import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (built by .scratch/webp-to-avif-probe/probe.mjs with sharp's WebP encoder; the animated
// fixture is an animated GIF converted through sharp's animated WebP output; never served here):
// static-lossless.webp — 96 B, one VP8L chunk (simple lossless), 64 × 32 px, hasAlpha: bands
//   172,32,84 / 18,96,196 / 210,140,28 opaque; right band top 28,44,120 alpha 128, bottom alpha 0.
//   Decoded (sharp/libwebp) exactly wherever alpha > 0; stored RGB 64,64,64 under alpha 0 reads 0,0,0.
// static-lossy.webp — 142 B, one VP8 (space) chunk (simple lossy), 64 × 32 px, no alpha.
// static-lossy-alpha.webp — 200 B, VP8X + ALPH + VP8 (extended lossy with alpha), 64 × 32 px.
// animated.webp — 328 B, VP8X + ANIM + 2×ANMF, 64 × 32 px, 2 pages at 100 ms: page 1 orange-red
//   214,64,28 left / transparent top-right / blue 28,110,190 bottom-right (decoded 215,64,28 and
//   27,110,189 at centres); page 2 solid purple, decoded 91,36,168 everywhere.
// Probe (repo @imagemagick/magick-wasm x86 build, mirroring image-codecs.ts: RIFF/WEBP sniff,
// WebP-pinned ping/read with frameCount unset, coalesce(), still-branch convert() writing
// images[0] only for AVIF, quality ?? 85 with no speed/lossless setting, AVIF brand verify):
// lossless default AVIF 549 B, brand 'avif' (not 'avis'), 64 × 32 px, 1 page, alpha preserved
// (128 exact at the sample); deviation vs the decoded lossless WebP max 4 per channel (mean 0.592),
// quality 100 max 1 (mean 0.208), quality 50 max 7 (mean 0.490) — quality 100 is not pixel-exact.
// Width 32 -> 32 × 16 px, 585 B. Lossy source AVIF 379 B, no alpha, deviation vs the decoded
// lossy WebP max 32 (mean 2.955, concentrated at band edges). Lossy-alpha AVIF 565 B, alpha kept.
// Animated AVIF 540 B, brand 'avif', 1 page: frame-1 pixels within 2 at centres, closest pixel to
// frame-2 purple at Manhattan RGB distance 102, deviation vs decoded frame 1 max 168/mean 82.886.
// Browser assertions below use a per-channel tolerance of 6 at band centres (probe centre
// deviations were ≤2; the larger full-image maxima sit on band edges, which are not sampled) and
// never assert RGB under fully transparent pixels. Exact encoded byte counts are probe
// measurements, not asserted in-browser (not proven identical across runtimes).
//
// Engine note: decoding/encoding is the MagickWASM worker in image-codecs.ts, not native browser
// WebP/AVIF handling, so native format support does not gate the conversion result.
const losslessPath = fileURLToPath(new URL('./fixtures/examples/webp-to-avif/static-lossless.webp', import.meta.url));
const lossyPath = fileURLToPath(new URL('./fixtures/examples/webp-to-avif/static-lossy.webp', import.meta.url));
const lossyAlphaPath = fileURLToPath(new URL('./fixtures/examples/webp-to-avif/static-lossy-alpha.webp', import.meta.url));
const animatedPath = fileURLToPath(new URL('./fixtures/examples/webp-to-avif/animated.webp', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

function webpChunks(bytes: Buffer): string[] {
  expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
  const names: string[] = [];
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const name = bytes.subarray(offset, offset + 4).toString('ascii');
    const size = bytes.readUInt32LE(offset + 4);
    names.push(name);
    offset += 8 + size + (size % 2);
  }
  return names;
}

async function pixel(buffer: Buffer, x: number, y: number, page = 0) {
  const { data, info } = await sharp(buffer, { page }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Probe tolerance: sampled band-centre deviations were ≤2 per channel at the default quality
// (full-image maxima of 4 lossless / 28 animated sit on band edges and are not sampled here).
// A tolerance of 6 absorbs wasm runtime variance without weakening the zone-level claims.
const TOL = 6;
async function expectPixelWithin(buffer: Buffer, x: number, y: number, expected: number[], tolerance = TOL) {
  const got = await pixel(buffer, x, y);
  for (let channel = 0; channel < 4; channel += 1) {
    expect(Math.abs(got[channel] - expected[channel]), `pixel ${x},${y} channel ${channel}: got ${got}, expected ~${expected}`).toBeLessThanOrEqual(tolerance);
  }
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert WebP to AVIF"; [data-wb-run] is the WorkbenchWorkflow
// selector and does not exist on this page. The locator therefore accepts either attribute,
// leading with [data-wb-run] as requested.
function runButton(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

async function convert(page: Page, filename: string) {
  await runButton(page).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 180_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('webp-to-avif landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/webp-to-avif/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/webp-to-avif\/$/);
  await expect(page.getByRole('heading', { name: 'Convert WebP to AVIF', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'animation-truth', 'worked-example', 'chunks-alpha-colour', 'limits-and-failures']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.wa-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // The private fixtures really are the sharp-built WebPs the probe measured.
  const lossless = await readFile(losslessPath);
  expect(lossless.length).toBe(96);
  expect(webpChunks(lossless)).toEqual(['VP8L']);
  await expect(sharp(lossless).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expect(await pixel(lossless, 8, 16)).toEqual([172, 32, 84, 255]);
  expect(await pixel(lossless, 24, 16)).toEqual([18, 96, 196, 255]);
  expect(await pixel(lossless, 40, 16)).toEqual([210, 140, 28, 255]);
  expect(await pixel(lossless, 56, 8)).toEqual([28, 44, 120, 128]);
  expect(await pixel(lossless, 56, 24)).toEqual([0, 0, 0, 0]); // stored 64,64,64 under alpha 0 is zeroed by decode

  const lossy = await readFile(lossyPath);
  expect(lossy.length).toBe(142);
  expect(webpChunks(lossy)).toEqual(['VP8 ']);
  await expect(sharp(lossy).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: false, channels: 3 });

  const lossyAlpha = await readFile(lossyAlphaPath);
  expect(lossyAlpha.length).toBe(200);
  expect(webpChunks(lossyAlpha)).toEqual(['VP8X', 'ALPH', 'VP8 ']);
  await expect(sharp(lossyAlpha).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true });
  expect((await pixel(lossyAlpha, 56, 8))[3]).toBe(128);
  expect((await pixel(lossyAlpha, 56, 24))[3]).toBe(0);

  const animated = await readFile(animatedPath);
  expect(animated.length).toBe(328);
  expect(webpChunks(animated)).toEqual(['VP8X', 'ANIM', 'ANMF', 'ANMF']);
  await expect(sharp(animated).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, pages: 2, hasAlpha: true, loop: 0, delay: [100, 100] });
  expect(await pixel(animated, 8, 16, 0)).toEqual([215, 64, 28, 255]); // frame 1 centre, lossy-decoded
  expect(await pixel(animated, 48, 24, 0)).toEqual([27, 110, 189, 255]);
  expect((await pixel(animated, 40, 8, 0))[3]).toBe(0);
  expect(await pixel(animated, 8, 16, 1)).toEqual([91, 36, 168, 255]); // frame 2: solid purple

  // Steps quote the real controls, including the AVIF quality default and the missing toggles.
  const steps = page.locator('.wa-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose WebP');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('AVIF quality');
  await expect(steps).toContainText('default of 85');
  await expect(steps).toContainText('no speed field');
  await expect(steps).toContainText('no lossless toggle');
  await expect(steps).toContainText('Convert WebP to AVIF');
  await expect(steps).toContainText('photo.avif');

  // Animation section makes the frame truth prominent: first frame only, still brand, measured absence.
  const animation = page.locator('section[aria-labelledby="animation-truth"]');
  await expect(animation).toContainText('only the first displayed frame is saved');
  await expect(animation).toContainText('328 B');
  await expect(animation).toContainText('540 B');
  await expect(animation).toContainText('avis');
  await expect(animation).toContainText('214, 64, 29, 255');
  await expect(animation).toContainText('91, 36, 168');
  await expect(page.locator('a[href="/image-tools/webp-to-gif/"]').first()).toBeVisible();

  // Worked example carries the probe-verified lossless numbers and the quality truth.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('64 × 32');
  await expect(worked).toContainText('96 B');
  await expect(worked).toContainText('549 B');
  await expect(worked).toContainText('173, 32, 84, 255');
  await expect(worked).toContainText('210, 140, 27, 255');
  await expect(worked).toContainText('28, 44, 121, 128');
  await expect(worked).toContainText('largest channel change was 4');
  await expect(worked).toContainText('32 × 16');
  await expect(worked).toContainText('585 B');
  await expect(worked).toContainText('not a pixel-exact switch');
  await expect(page.locator('a[href="/image-tools/webp-to-png/"]').first()).toBeVisible();

  // Chunks section: RIFF-only sniff, three layouts/alpha homes, second lossy generation, sRGB/strip.
  const chunks = page.locator('section[aria-labelledby="chunks-alpha-colour"]');
  await expect(chunks).toContainText('RIFF');
  await expect(chunks).toContainText('does not inspect which chunks follow');
  await expect(chunks).toContainText('VP8L');
  await expect(chunks).toContainText('ALPH');
  await expect(chunks).toContainText('565 B');
  await expect(chunks).toContainText('second lossy generation');
  await expect(chunks).toContainText('57, 81, 171');
  await expect(chunks).toContainText('8-bit sRGB');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.wa-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('48 frames');
  await expect(details).toContainText('12 million pixels');
  await expect(details).toContainText('photo.avif');
  await expect(details).toContainText('This file could not be read as a supported image. Choose a valid file in one of the listed formats.');
  await expect(details).toContainText('This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.');
  await expect(details).toContainText('Check the image settings and try again.');
  await expect(details).toContainText('The requested image could not be encoded. Try a smaller image or another output format.');
  await expect(details).toContainText('Processing took too long on this device. Try a smaller image or fewer frames.');
  await expect(details).toContainText('The image processor could not start. Reload the page or try a current browser.');

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  const visibleQuestions = await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim()));
  expect(faqNode.mainEntity.length).toBe(visibleQuestions.length);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('webp-to-avif lossless fixture runs through the real controls: AVIF brand, dimensions, pixels within probe tolerance, quality 100, width fit', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/webp-to-avif/');
  await page.locator('input[type=file]').setInputFiles(losslessPath);

  // Defaults (size and quality blank = coded quality 85): lossy pixels within tolerance of the
  // decoded lossless source, half-transparent alpha kept, transparent band still alpha 0.
  const full = await convert(page, 'static-lossless.avif');
  expect(full.subarray(8, 12).toString('ascii')).toBe('avif'); // ftyp major brand, as verifyOutput checks (not avis)
  await expect(sharp(full).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, pages: 1, hasAlpha: true });
  await expectPixelWithin(full, 8, 16, [172, 32, 84, 255]);
  await expectPixelWithin(full, 24, 16, [18, 96, 196, 255]);
  await expectPixelWithin(full, 40, 16, [210, 140, 28, 255]);
  await expectPixelWithin(full, 56, 8, [28, 44, 120, 128]);
  expect((await pixel(full, 56, 24))[3]).toBeLessThanOrEqual(TOL); // alpha only; RGB under alpha 0 is not asserted

  // Quality 100 is wired through the same branch (no lossless switch in code); probe maximum was 1,
  // asserted here within the same tolerance of 6. Clear it afterwards.
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('100');
  const q100 = await convert(page, 'static-lossless.avif');
  expect(q100.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(q100).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, pages: 1, hasAlpha: true });
  await expectPixelWithin(q100, 8, 16, [172, 32, 84, 255]);
  await expectPixelWithin(q100, 40, 16, [210, 140, 28, 255]);
  await page.getByRole('spinbutton', { name: 'AVIF quality', exact: true }).fill('');

  // Width only: fits proportionally to 32 × 16 px, zones intact within tolerance (probe alpha at
  // the scaled semi-transparent centre read 130, so that sample allows 8).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'static-lossless.avif');
  expect(fitted.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 32, height: 16, pages: 1, hasAlpha: true });
  await expectPixelWithin(fitted, 4, 8, [172, 32, 84, 255]);
  await expectPixelWithin(fitted, 12, 8, [18, 96, 196, 255]);
  await expectPixelWithin(fitted, 20, 8, [210, 140, 28, 255]);
  await expectPixelWithin(fitted, 28, 4, [28, 44, 120, 128], 8);
});

test('webp-to-avif extended lossy-alpha fixture keeps semi-transparency through the real controls', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/webp-to-avif/');
  await page.locator('input[type=file]').setInputFiles(lossyAlphaPath);

  const out = await convert(page, 'static-lossy-alpha.avif');
  expect(out.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(out).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, pages: 1, hasAlpha: true });
  await expectPixelWithin(out, 8, 16, [173, 32, 84, 255]); // lossy-decoded centre (VP8 already moved it by 1)
  // Alpha is the claim in the right band: half stays half, clear stays clear (RGB not asserted there).
  expect(Math.abs((await pixel(out, 56, 8))[3] - 128)).toBeLessThanOrEqual(TOL);
  expect((await pixel(out, 56, 24))[3]).toBeLessThanOrEqual(TOL);
});

test('webp-to-avif animated fixture: only the first frame is exported, as a still avif-brand page with no second-frame purple', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/webp-to-avif/');
  await page.locator('input[type=file]').setInputFiles(animatedPath);

  const out = await convert(page, 'animated.avif');
  // Still image, not a sequence: major brand avif (an animated export would be avis) and one page.
  expect(out.subarray(8, 12).toString('ascii')).toBe('avif');
  await expect(sharp(out).metadata()).resolves.toMatchObject({ mediaType: 'image/avif', width: 64, height: 32, pages: 1, hasAlpha: true });

  // Frame 1 survives (asserted against the decoded frame-1 centres the probe measured):
  // orange-red left half, blue bottom-right, transparent top-right (alpha only).
  await expectPixelWithin(out, 8, 16, [215, 64, 28, 255]);
  await expectPixelWithin(out, 48, 24, [27, 110, 189, 255]);
  expect((await pixel(out, 40, 8))[3]).toBeLessThanOrEqual(TOL);

  // Frame 2 (solid decoded 91, 36, 168 purple) does not: every sampled point is far from that
  // purple (probe closest pixel over the whole output was Manhattan distance 102).
  for (const [x, y] of [[8, 16], [40, 8], [48, 24], [0, 0], [63, 31]]) {
    const [r, g, b] = await pixel(out, x, y);
    expect(Math.abs(r - 91) + Math.abs(g - 36) + Math.abs(b - 168), `purple distance at ${x},${y}`).toBeGreaterThan(60);
  }
});

test('webp-to-avif refusals: non-WebP bytes named .webp are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Plain text named .webp fails the RIFF/WEBP signature sniff and is refused as unreadable.
  await page.goto('/image-tools/webp-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.webp', mimeType: 'image/webp', buffer: Buffer.from('not a webp file at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Genuine PNG bytes named .webp identify as PNG, not the expected WebP, and get the same refusal.
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
  await page.goto('/image-tools/webp-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.webp', mimeType: 'image/webp', buffer: png });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // RIFF/WEBP header with unreadable chunks passes the sniff; the WebP decoder then refuses in
  // readImages and the worker reports the generic could-not-be-read message in the browser
  // (browser-verified), still with no download.
  const garbage = Buffer.concat([Buffer.from('RIFF\x08\x00\x00\x00WEBP'), Buffer.alloc(32, 0xff)]);
  await page.goto('/image-tools/webp-to-avif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'garbage.webp', mimeType: 'image/webp', buffer: garbage });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.avif/ })).toHaveCount(0);

  // Dropped as UI-unreachable (no live assertion):
  // - the shared 'sequence' refusal can only trigger when avis/acTL bytes are misnamed .webp;
  //   the input stage accepts only .webp names/WebP mime types, and the message text refers to
  //   still PNG/AVIF/HEIC images, not to WebP input, so no WebP path reaches it.
  // - running with no file selected cannot be triggered from the tool stage: the run button sits
  //   inside the workspace, which stays hidden until a file is chosen, so the workflow's
  //   minimum-files guard is UI-unreachable here (the landing quotes only reachable refusals).
  await page.goto('/app/webp-to-avif/');
  await expect(runButton(page)).toBeHidden();
});

test('webp-to-avif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/webp-to-avif/');
    await expectPublicGuide(page);
    await expect(page.locator('.wa-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for webp-to-avif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/webp-to-avif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.wa-steps')).toHaveCount(0);
});
