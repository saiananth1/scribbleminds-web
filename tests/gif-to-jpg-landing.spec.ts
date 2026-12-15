import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (starting bytes copied from tests/fixtures/examples/gif-to-avif/; the probe outputs
// beside them are code-equivalent Node Magick WASM x86 outputs mirroring image-codecs.ts):
// static.gif — 170 bytes, GIF89a, 64 × 32 px, 1 frame: left half opaque 220, 36, 34; top-right
//   quarter transparent (single transparent palette index); bottom-right quarter opaque 32, 120, 208.
// animated.gif — 261 bytes, GIF89a, 64 × 32 px, 2 frames (100 ms): frame 1 identical zones to
//   static.gif; frame 2 solid opaque 36, 180, 90 green everywhere.
// static.jpg / animated.jpg — published probe outputs: both 340 bytes, JPEG SOI FF D8 FF, SOF0
//   baseline, sampling 0x11 on all components, 64 × 32 px, no alpha, byte-identical to each other
//   (first frame only). Probe pixels at default quality 92 (quality ?? 92, alpha removed over
//   white): (8,16) 220, 36, 34; (48,24) 32, 120, 209; transparent quarter centre (40,8) exactly
//   255, 255, 255; deviation vs the white-flattened source max 1 per channel (mean 0.083).
//   Quality 100 probe: 345 bytes, same centres/max. Quality 75 probe: 310 bytes, centres within
//   2, whole-picture max deviation 64 (mean 1.537). Width 32: 32 × 16 px, 391 bytes.
//
// Engine note: decoding/encoding here is the MagickWASM worker in image-codecs.ts, not native
// browser GIF/JPEG handling, so native format support does not gate the conversion result.
// Browser assertions check SOI bytes, dimensions, the exact white-flattened centre and opaque
// pixels within the probe-measured tolerance, plus a broad byte range — not byte identity with
// the Node probe outputs, which is not claimed across wasm runtimes.
const staticGifPath = fileURLToPath(new URL('./fixtures/examples/gif-to-jpg/static.gif', import.meta.url));
const animatedGifPath = fileURLToPath(new URL('./fixtures/examples/gif-to-jpg/animated.gif', import.meta.url));
const staticJpgPath = fileURLToPath(new URL('./fixtures/examples/gif-to-jpg/static.jpg', import.meta.url));
const animatedJpgPath = fileURLToPath(new URL('./fixtures/examples/gif-to-jpg/animated.jpg', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

async function pixel(buffer: Buffer, x: number, y: number, page = 0) {
  const { data, info } = await sharp(buffer, { page }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// Lossy JPEG decode: opaque channels may move by the probe-measured amount (max 1 at centres at
// quality 92; tolerance 6 allows encoder/runtime variation). JPG has no alpha, so only RGB is
// compared; the white-flattened centre is asserted exactly (large flat block, probe-exact).
function expectRgbClose(actual: readonly number[], expected: readonly number[], tolerance = 6) {
  for (let channel = 0; channel < 3; channel += 1) {
    expect(Math.abs(actual[channel] - expected[channel]), `channel ${channel}`).toBeLessThanOrEqual(tolerance);
  }
}

function expectWhite(actual: readonly number[]) {
  expect(actual.slice(0, 3)).toEqual([255, 255, 255]);
}

function expectJpegSoi(buffer: Buffer) {
  expect(buffer[0]).toBe(0xff);
  expect(buffer[1]).toBe(0xd8);
  expect(buffer[2]).toBe(0xff);
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert GIF to JPG"; [data-wb-run] is the WorkbenchWorkflow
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

test('gif-to-jpg landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/gif-to-jpg/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/gif-to-jpg\/$/);
  await expect(page.getByRole('heading', { name: 'Convert GIF to JPG', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'animation-truth', 'worked-example', 'white-flatten-quality', 'limits-and-failures']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.gj-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // The private fixture set really is the 170-byte static GIF, the 261-byte 2-frame GIF, and the
  // two 340-byte probe JPGs (byte-identical: first frame only, SOI FF D8 FF, no alpha channel).
  const staticGif = await readFile(staticGifPath);
  const animatedGif = await readFile(animatedGifPath);
  const staticJpg = await readFile(staticJpgPath);
  const animatedJpg = await readFile(animatedJpgPath);
  expect(staticGif.length).toBe(170);
  expect(staticGif.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  await expect(sharp(staticGif).metadata()).resolves.toMatchObject({ format: 'gif', width: 64, height: 32, pages: 1, hasAlpha: true });
  expect(await pixel(staticGif, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(staticGif, 40, 8)).toEqual([0, 0, 0, 0]);
  expect(await pixel(staticGif, 48, 24)).toEqual([32, 120, 208, 255]);

  expect(animatedGif.length).toBe(261);
  expect(animatedGif.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  await expect(sharp(animatedGif).metadata()).resolves.toMatchObject({ format: 'gif', width: 64, height: 32, pages: 2, hasAlpha: true });
  expect(await pixel(animatedGif, 8, 16, 0)).toEqual([220, 36, 34, 255]); // frame 1: red
  expect(await pixel(animatedGif, 8, 16, 1)).toEqual([36, 180, 90, 255]); // frame 2: solid green

  for (const jpg of [staticJpg, animatedJpg]) {
    expect(jpg.length).toBe(340);
    expectJpegSoi(jpg);
    await expect(sharp(jpg).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false, channels: 3 });
    expectRgbClose(await pixel(jpg, 8, 16), [220, 36, 34]);
    expectRgbClose(await pixel(jpg, 48, 24), [32, 120, 208]);
    expectWhite(await pixel(jpg, 40, 8)); // transparent quarter flattened to white (exact in probe)
  }
  expect(animatedJpg.equals(staticJpg)).toBe(true); // probe: animated export == first-frame export

  // Steps quote the real controls; JPG quality defaults to 92 when blank.
  const steps = page.locator('.gj-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose GIF');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('JPG quality');
  await expect(steps).toContainText('Convert GIF to JPG');
  await expect(steps).toContainText('photo.jpg');

  // Animation section makes the frame truth prominent: first frame only, no picker, green absent.
  const animation = page.locator('section[aria-labelledby="animation-truth"]');
  await expect(animation).toContainText('only the first displayed frame is saved');
  await expect(animation).toContainText('261 bytes');
  await expect(animation).toContainText('340 bytes');
  await expect(animation).toContainText('byte-identical');
  await expect(animation).toContainText('183');
  await expect(page.locator('a[href="/image-tools/gif-to-webp/"]').first()).toBeVisible();

  // Worked example carries probe-verified dimensions, bytes and pixel outcomes.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('64 × 32');
  await expect(worked).toContainText('170 bytes');
  await expect(worked).toContainText('340-byte JPG');
  await expect(worked).toContainText('220, 36, 34');
  await expect(worked).toContainText('32, 120, 209');
  await expect(worked).toContainText('255, 255, 255');
  await expect(worked).toContainText('345-byte');
  await expect(worked).toContainText('310-byte');
  await expect(worked).toContainText('32 × 16');
  await expect(worked).toContainText('391 bytes');
  await expect(page.locator('a[href="/image-tools/gif-to-png/"]').first()).toBeVisible();

  // White-flatten/quality section: binary source alpha, baked palette, default 92, sRGB mapping.
  const flatten = page.locator('section[aria-labelledby="white-flatten-quality"]');
  await expect(flatten).toContainText('on or off');
  await expect(flatten).toContainText('Blank quality means 92');
  await expect(flatten).toContainText('256-colour palette');
  await expect(flatten).toContainText('8-bit sRGB');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.gj-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('48 frames');
  await expect(details).toContainText('12 million pixels');
  await expect(details).toContainText('photo.jpg');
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

test('gif-to-jpg test fixture runs through the real controls: JPEG SOI, dimensions and pixels in tolerance, white-flattened centre exact, width fit', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/gif-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(staticGifPath);

  // Defaults (both size fields blank, quality 92): JPEG signature, same dimensions, no alpha,
  // frame pixels within the probe-measured tolerance, transparent quarter exactly white.
  const full = await convert(page, 'static.jpg');
  expectJpegSoi(full);
  expect(full.length).toBeGreaterThanOrEqual(200); // broad range only; no browser byte-identity claim
  expect(full.length).toBeLessThanOrEqual(600);
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false, channels: 3 });
  expectRgbClose(await pixel(full, 8, 16), [220, 36, 34]);
  expectRgbClose(await pixel(full, 48, 24), [32, 120, 208]);
  expectWhite(await pixel(full, 40, 8));

  // Width only: fits proportionally to 32 × 16 px, pixel zones intact, white centre exact.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'static.jpg');
  expectJpegSoi(fitted);
  expect(fitted.length).toBeGreaterThanOrEqual(200);
  expect(fitted.length).toBeLessThanOrEqual(700);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 32, height: 16, hasAlpha: false, channels: 3 });
  expectRgbClose(await pixel(fitted, 4, 8), [220, 36, 34]);
  expectRgbClose(await pixel(fitted, 24, 12), [32, 120, 208]);
  expectWhite(await pixel(fitted, 20, 4));
});

test('gif-to-jpg animated fixture: only the first frame is exported, as a still JPEG with no second-frame green', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/gif-to-jpg/');
  await page.locator('input[type=file]').setInputFiles(animatedGifPath);

  const out = await convert(page, 'animated.jpg');
  // Still image, not a sequence: JPEG SOI bytes, one 64 × 32 frame, no alpha channel.
  expectJpegSoi(out);
  expect(out.length).toBeGreaterThanOrEqual(200);
  expect(out.length).toBeLessThanOrEqual(600);
  await expect(sharp(out).metadata()).resolves.toMatchObject({ format: 'jpeg', width: 64, height: 32, hasAlpha: false, channels: 3 });

  // Frame 1 survives: red left half, blue bottom-right, transparent top-right flattened white.
  expectRgbClose(await pixel(out, 8, 16), [220, 36, 34]);
  expectRgbClose(await pixel(out, 48, 24), [32, 120, 208]);
  expectWhite(await pixel(out, 40, 8));

  // Frame 2 (solid 36, 180, 90 green) does not: every sampled point is far from that green
  // (probe minimum summed-channel distance 183; assertion threshold 60).
  for (const [x, y] of [[8, 16], [40, 8], [48, 24], [0, 0], [63, 31]]) {
    const [r, g, b] = await pixel(out, x, y);
    expect(Math.abs(r - 36) + Math.abs(g - 180) + Math.abs(b - 90), `green distance at ${x},${y}`).toBeGreaterThan(60);
  }
});

test('gif-to-jpg refusals: non-GIF bytes named .gif are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Bytes without a GIF89a/GIF87a signature are refused as unreadable, not converted.
  await page.goto('/image-tools/gif-to-jpg/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.gif', mimeType: 'image/gif', buffer: Buffer.from('not a gif') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.jpg/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run button sits
  // inside the generic workspace, which stays hidden until a file is chosen, so the workflow's
  // minimum-files guard is UI-unreachable here and no live no-file assertion is made (the landing
  // quotes only reachable refusals).
  await page.goto('/app/gif-to-jpg/');
  await expect(runButton(page)).toBeHidden();
});

test('gif-to-jpg landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/gif-to-jpg/');
    await expectPublicGuide(page);
    await expect(page.locator('.gj-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for gif-to-jpg stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/gif-to-jpg/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gj-steps')).toHaveCount(0);
});
