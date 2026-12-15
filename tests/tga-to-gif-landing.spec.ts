import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (hand-built by .scratch/tga-to-gif-probe/probe.mjs):
// rgba.tga — 64 × 32 px, 32-bit, descriptor 0x08 (bottom-origin, 8 alpha bits), 8,210 bytes
// (18 header + 64×32×4 pixel bytes, no footer, so it passes the strict header/size
// recognition in image-codecs.ts identifyTga). Displayed: top-left quarter opaque
// 220, 36, 34; top-right quarter fully transparent (0, 0, 0, 0); bottom-left quarter
// 32, 120, 208; bottom-right quarter 24, 190, 96 at alpha 128.
// rgba.gif beside it is the code-equivalent Node probe output (repo
// @imagemagick/magick-wasm x86 build, following image-codecs.ts: frameCount 1,
// auto-orient, sRGB handling, strip, depth 8, no GIF prepareOutput branch):
// GIF89a, 191 bytes, 64 × 32 px, one frame, 4-entry global colour table (LSD
// packed byte 0xf1 at offset 10), transparent index 0 in the graphics control
// extension. Decoded pixels: opaque quarters unchanged; transparent quarter
// 0, 0, 0, 0; alpha-128 quadrant 24, 190, 96, 255 (snapped opaque, colour kept).
// Width 32 (height blank) gave 32 × 16 px, 238 bytes in the same probe, with
// interior pixels (4,4)=220,36,34,255 (20,4)=0,0,0,0 (24,12)=24,190,96,255.
//
// origin-bottom.tga / origin-top.tga — the same 8 × 4 px 24-bit picture
// (114 bytes each: 18 + 8×4×3) saved with descriptor 0x00 (rows stored
// bottom-first) and 0x20 (top-to-bottom bit set). The probe converted both to
// byte-identical 101-byte GIFs, and a 0x30 top-right variant matched too.
//
// Alpha sweep probed separately (15 × 1 px, alpha 0..255 in steps): alpha below
// 128 stores transparent, 128 and above opaque — the landing quotes only the
// probed half-alpha quadrant plus this threshold.
//
// Engine note: decoding/encoding here is the MagickWASM worker in image-codecs.ts,
// not any native TGA support (browsers have none), so the conversion result does
// not depend on browser image support. The desktop-chromium project therefore
// asserts byte length and byte equality with the probe GIF strictly. Other
// projects assert header, format, dimensions and pixels, but not the exact
// encoded byte count (recorded in the probe log as the one quantity not proven
// identical across runtimes), so Chromium assertions are never weakened.
const publishedTga = fileURLToPath(new URL('./fixtures/examples/tga-to-gif/rgba.tga', import.meta.url));
const publishedGif = fileURLToPath(new URL('./fixtures/examples/tga-to-gif/rgba.gif', import.meta.url));
const originBottom = fileURLToPath(new URL('./fixtures/examples/tga-to-gif/origin-bottom.tga', import.meta.url));
const originTop = fileURLToPath(new URL('./fixtures/examples/tga-to-gif/origin-top.tga', import.meta.url));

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

// Minimal decoder for the hand-built uncompressed fixtures only: reads the
// 18-byte header, then BGRA/BGR rows honouring the top-origin descriptor bit.
function tgaPixel(bytes: Buffer, x: number, y: number) {
  const width = bytes.readUInt16LE(12);
  const height = bytes.readUInt16LE(14);
  const depth = bytes[16];
  const topOrigin = (bytes[17] & 0x20) !== 0;
  const storedRow = topOrigin ? y : height - 1 - y;
  const offset = 18 + bytes[0] + (storedRow * width + x) * (depth / 8);
  const [b, g, r, a] = bytes.subarray(offset, offset + (depth / 8));
  return [r, g, b, depth === 32 ? a : 255];
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the
// run button carries data-run and the label "Convert TGA to GIF"; [data-wb-run] is the
// WorkbenchWorkflow selector and does not exist on this page. The locator therefore
// accepts either attribute, leading with [data-wb-run] as requested.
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

test('tga-to-gif landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/tga-to-gif/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/tga-to-gif\/$/);
  await expect(page.getByRole('heading', { name: 'Convert TGA to GIF', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'origin-alpha', 'limits-and-failures']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.tg-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // The private fixture pair really is the 8,210-byte TGA and its 191-byte GIF.
  const tgaBytes = await readFile(publishedTga);
  const gifBytes = await readFile(publishedGif);
  expect(tgaBytes.length).toBe(8210);
  expect(tgaBytes[1]).toBe(0); // no colour map
  expect(tgaBytes[2]).toBe(2); // uncompressed true-colour
  expect(tgaBytes.readUInt16LE(12)).toBe(64);
  expect(tgaBytes.readUInt16LE(14)).toBe(32);
  expect(tgaBytes[16]).toBe(32);
  expect(tgaBytes[17]).toBe(0x08); // 8 alpha bits, bottom-origin storage
  expect(tgaPixel(tgaBytes, 8, 8)).toEqual([220, 36, 34, 255]);
  expect(tgaPixel(tgaBytes, 40, 8)).toEqual([0, 0, 0, 0]);
  expect(tgaPixel(tgaBytes, 8, 24)).toEqual([32, 120, 208, 255]);
  expect(tgaPixel(tgaBytes, 48, 24)).toEqual([24, 190, 96, 128]);

  expect(gifBytes.length).toBe(191);
  expect(gifBytes.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  expect(gifBytes.readUInt16LE(6)).toBe(64);
  expect(gifBytes.readUInt16LE(8)).toBe(32);
  expect(gifBytes[10]).toBe(0xf1); // GCT present, 2^((0xf1 & 7) + 1) = 4 entries
  await expect(sharp(gifBytes).metadata()).resolves.toMatchObject({ format: 'gif', width: 64, height: 32, pages: 1, hasAlpha: true, isPalette: true });
  expect(await pixel(gifBytes, 8, 8)).toEqual([220, 36, 34, 255]); // opaque colour preserved
  expect(await pixel(gifBytes, 40, 8)).toEqual([0, 0, 0, 0]); // fully transparent stays transparent
  expect(await pixel(gifBytes, 48, 24)).toEqual([24, 190, 96, 255]); // alpha 128 snapped opaque, colour kept

  // The origin pair really is one 24-bit picture under both descriptor bits.
  const bottomBytes = await readFile(originBottom);
  const topBytes = await readFile(originTop);
  for (const bytes of [bottomBytes, topBytes]) {
    expect(bytes.length).toBe(114);
    expect(bytes[2]).toBe(2);
    expect(bytes.readUInt16LE(12)).toBe(8);
    expect(bytes.readUInt16LE(14)).toBe(4);
    expect(bytes[16]).toBe(24);
  }
  expect(bottomBytes[17]).toBe(0x00); // bottom-origin storage
  expect(topBytes[17]).toBe(0x20); // top-to-bottom bit set
  expect(tgaPixel(bottomBytes, 0, 0)).toEqual([255, 0, 0, 255]);
  expect(tgaPixel(topBytes, 0, 0)).toEqual([255, 0, 0, 255]);
  expect(tgaPixel(bottomBytes, 0, 3)).toEqual([200, 180, 20, 255]);
  expect(tgaPixel(topBytes, 5, 2)).toEqual([0, 128, 0, 255]);

  // Steps quote the real controls; there is no quality field for GIF output.
  const steps = page.locator('.tg-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose TGA');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('no quality field');
  await expect(steps).toContainText('Convert TGA to GIF');
  await expect(steps).toContainText('sprite.gif');

  // Worked example carries the probe-verified dimensions, bytes and pixel outcomes.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('64 × 32');
  await expect(worked).toContainText('8,210 bytes');
  await expect(worked).toContainText('191-byte GIF89a');
  await expect(worked).toContainText('220, 36, 34, 255');
  await expect(worked).toContainText('32, 120, 208, 255');
  await expect(worked).toContainText('0, 0, 0, 0');
  await expect(worked).toContainText('24, 190, 96, 255');
  await expect(worked).toContainText('32 × 16');
  await expect(worked).toContainText('238 bytes');

  // Origin/alpha section: descriptor bits, the 128 snap point, 256-entry ceiling, PNG sibling.
  const origin = page.locator('section[aria-labelledby="origin-alpha"]');
  await expect(origin).toContainText('0x20');
  await expect(origin).toContainText('byte-identical 101-byte GIFs');
  await expect(origin).toContainText('below 128');
  await expect(origin).toContainText('up to 256');
  await expect(page.locator('a[href="/image-tools/tga-to-png/"]').first()).toBeVisible();

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.tg-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('TRUEVISION-XFILE.');
  await expect(details).toContainText('This TGA file uses compression or a pixel depth this tool cannot read. Re-save it as an uncompressed 24-bit or 32-bit TGA and try again.');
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

test('tga-to-gif test fixture runs through the real controls: GIF89a header, dimensions, transparent and snapped-alpha pixels, origin pair, width fit', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/tga-to-gif/');
  await page.locator('input[type=file]').setInputFiles(publishedTga);

  // Defaults (both size fields blank): bottom-first storage shown upright,
  // transparent quarter stays transparent, half-alpha quadrant opaque.
  const full = await convert(page, 'rgba.gif');
  expect(full.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  if (isChromium) {
    // Strict on Chromium only (see engine note above): exact probe bytes.
    expect(full.length).toBe(191);
    expect(full.equals(await readFile(publishedGif))).toBe(true);
  }
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'gif', width: 64, height: 32, pages: 1, hasAlpha: true });
  expect(await pixel(full, 8, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 40, 8)).toEqual([0, 0, 0, 0]);
  expect(await pixel(full, 8, 24)).toEqual([32, 120, 208, 255]);
  expect(await pixel(full, 48, 24)).toEqual([24, 190, 96, 255]);

  // Width only: fits proportionally to 32 × 16 px, interior pixel zones intact.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'rgba.gif');
  expect(fitted.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  if (isChromium) expect(fitted.length).toBe(238);
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'gif', width: 32, height: 16, pages: 1 });
  expect(await pixel(fitted, 4, 4)).toEqual([220, 36, 34, 255]);
  expect(await pixel(fitted, 20, 4)).toEqual([0, 0, 0, 0]);
  expect(await pixel(fitted, 24, 12)).toEqual([24, 190, 96, 255]);

  // Origin case: the same 8 × 4 picture stored bottom-first (0x00) and
  // top-first (0x20) must display identically — top row red at (0,0),
  // bottom row ochre at (0,3) — and encode to the same bytes in this engine.
  await page.goto('/image-tools/tga-to-gif/');
  await page.locator('input[type=file]').setInputFiles(originBottom);
  const fromBottom = await convert(page, 'origin-bottom.gif');
  expect(fromBottom.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  await expect(sharp(fromBottom).metadata()).resolves.toMatchObject({ format: 'gif', width: 8, height: 4, pages: 1 });
  expect(await pixel(fromBottom, 0, 0)).toEqual([255, 0, 0, 255]);
  expect(await pixel(fromBottom, 0, 3)).toEqual([200, 180, 20, 255]);
  expect(await pixel(fromBottom, 5, 2)).toEqual([0, 128, 0, 255]);

  await page.locator('input[type=file]').setInputFiles(originTop);
  const fromTop = await convert(page, 'origin-top.gif');
  expect(fromTop.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  await expect(sharp(fromTop).metadata()).resolves.toMatchObject({ format: 'gif', width: 8, height: 4, pages: 1 });
  expect(await pixel(fromTop, 0, 0)).toEqual([255, 0, 0, 255]);
  expect(await pixel(fromTop, 0, 3)).toEqual([200, 180, 20, 255]);
  expect(await pixel(fromTop, 5, 2)).toEqual([0, 128, 0, 255]);
  expect(fromTop.equals(fromBottom)).toBe(true);
});

test('tga-to-gif refusals: non-TGA bytes and a footerless RLE TGA are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Bytes that are not a recognised TGA are refused as unreadable, not converted.
  await page.goto('/image-tools/tga-to-gif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.tga', mimeType: 'image/x-tga', buffer: Buffer.from('not a tga file at all......') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.gif/ })).toHaveCount(0);

  // A run-length encoded type-10 TGA without the footer signature fails the
  // strict header recognition (type must be 2) while still looking TGA-like,
  // so it gets the compression/depth refusal instead of the generic one.
  // The decoder alone would read these packets; the tool never hands it the file.
  const rle = Buffer.alloc(18 + 8);
  rle[2] = 10; // RLE true-colour
  rle.writeUInt16LE(8, 12);
  rle.writeUInt16LE(2, 14);
  rle[16] = 24;
  rle.set([0x87, 0, 0, 255], 18); // run of 8 red (BGR) — first stored row
  rle.set([0x87, 255, 0, 0], 22); // run of 8 blue (BGR) — second stored row
  await page.goto('/image-tools/tga-to-gif/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'packed.tga',
    mimeType: 'image/x-tga',
    buffer: rle,
  });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This TGA file uses compression or a pixel depth this tool cannot read. Re-save it as an uncompressed 24-bit or 32-bit TGA and try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.gif/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run
  // button sits inside the generic workspace, which stays hidden until a file is
  // chosen, so the workflow's minimum-files guard is UI-unreachable here and no
  // live no-file assertion is made (the landing quotes only reachable refusals).
  await page.goto('/app/tga-to-gif/');
  await expect(runButton(page)).toBeHidden();
});

test('tga-to-gif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/tga-to-gif/');
    await expectPublicGuide(page);
    await expect(page.locator('.tg-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for tga-to-gif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/tga-to-gif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.tg-steps')).toHaveCount(0);
});
