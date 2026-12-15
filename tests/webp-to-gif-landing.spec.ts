import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures (built in .scratch/webp-to-gif-probe/probe.mjs with sharp; the conversion itself is
// the code-equivalent Node Magick WASM mirror of image-codecs.ts — RIFF/WEBP identify,
// frameCount unset, coalesce(), convert() GIF branch: per-frame resize + no-op prepareOutput,
// collection write, GIF89a verify):
// static.webp — 70 bytes, still VP8L, 64 × 32 px: left half opaque 220, 36, 34; top-right quarter
//   fully transparent; bottom-right quarter opaque 32, 120, 208.
// animated.webp — 182 bytes, VP8X/ANIM (loop count 3) + two full-canvas ANMF frames, durations
//   120/240 ms, VP8L subchunks: frame 1 the same zones as static; frame 2 solid 36, 180, 90 green.
// static.gif — 170 bytes, probe output: GIF89a, 1 frame, GCE delay 0/disposal 0/transparent index 0,
//   no NETSCAPE block, pixels exact.
// animated.gif — 261 bytes, probe output: GIF89a, 2 full-canvas frames, GCE delays 12/24 cs,
//   disposal 1/1, NETSCAPE loop raw 2 (= 3 total plays), frame 1 transparent index 0, frame 2 no
//   transparency with a 2-entry local colour table.
// Probe-only variants (in .scratch only) measured: loop 0 → NETSCAPE 0; loop 1 → no NETSCAPE block;
// 33/105 ms → 3/11 cs; 15/25 ms → 2/3 cs; ANMF-patched 4/0 ms → 0/0 cs; alpha ramp snaps at 128
// (127 clear, 128 solid); a 2,048-colour still → 256-entry palette, max channel change 19.
//
// Engine note: decoding/encoding here is the MagickWASM worker in image-codecs.ts, not native
// browser WebP/GIF handling, so native format support does not gate the conversion result; it can
// only affect the in-page preview. Browser assertions therefore check GIF structure, dimensions,
// pages, delays, loop and pixels, not exact encoded bytes, which are not proven identical across
// wasm runtimes (the published .gif fixtures above are the Node x86 probe bytes).
const staticWebpPath = fileURLToPath(new URL('./fixtures/examples/webp-to-gif/static.webp', import.meta.url));
const animatedWebpPath = fileURLToPath(new URL('./fixtures/examples/webp-to-gif/animated.webp', import.meta.url));
const staticGifPath = fileURLToPath(new URL('./fixtures/examples/webp-to-gif/static.gif', import.meta.url));
const animatedGifPath = fileURLToPath(new URL('./fixtures/examples/webp-to-gif/animated.gif', import.meta.url));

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

function u24le(buffer: Buffer, offset: number) {
  return buffer[offset] | (buffer[offset + 1] << 8) | (buffer[offset + 2] << 16);
}

// Minimal RIFF walker for the published WebP source fixtures: chunk types plus VP8X flags/canvas,
// ANIM loop, and per-ANMF duration/dispose/blend/subchunks.
function parseWebP(buffer: Buffer) {
  expect(buffer.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(buffer.subarray(8, 12).toString('ascii')).toBe('WEBP');
  const result = {
    chunkTypes: [] as string[],
    vp8xFlags: undefined as number | undefined,
    canvasWidth: undefined as number | undefined,
    canvasHeight: undefined as number | undefined,
    animLoop: undefined as number | undefined,
    frames: [] as { duration: number; blend: number; dispose: number; subchunks: string[] }[],
  };
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const type = buffer.subarray(offset, offset + 4).toString('ascii');
    const size = buffer.readUInt32LE(offset + 4);
    const payload = offset + 8;
    result.chunkTypes.push(type);
    if (type === 'VP8X') {
      result.vp8xFlags = buffer[payload];
      result.canvasWidth = u24le(buffer, payload + 4) + 1;
      result.canvasHeight = u24le(buffer, payload + 7) + 1;
    } else if (type === 'ANIM') {
      result.animLoop = buffer.readUInt16LE(payload + 4);
    } else if (type === 'ANMF') {
      const flagByte = buffer[payload + 15];
      const frame = {
        duration: u24le(buffer, payload + 12),
        blend: (flagByte >> 1) & 1,
        dispose: flagByte & 1,
        subchunks: [] as string[],
      };
      let sub = payload + 16;
      const end = payload + size;
      while (sub + 8 <= end) {
        const subSize = buffer.readUInt32LE(sub + 4);
        frame.subchunks.push(buffer.subarray(sub, sub + 4).toString('ascii'));
        sub += 8 + subSize + (subSize % 2);
      }
      result.frames.push(frame);
    }
    offset = payload + size + (size % 2);
  }
  return result;
}

interface GifFrame {
  left: number;
  top: number;
  width: number;
  height: number;
  delayCs: number;
  disposal: number;
  transparentFlag: number;
  transIndex: number;
  lctEntries: number;
}

// Minimal GIF89a block walker: header/logical screen, NETSCAPE loop field (raw stored value),
// and per-frame Graphic Control delay/disposal/transparency plus image geometry.
function parseGif(buffer: Buffer) {
  expect(buffer.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  const packed0 = buffer[10];
  const gctEntries = packed0 & 0x80 ? 2 ** ((packed0 & 7) + 1) : 0;
  const result = {
    header: 'GIF89a',
    logicalWidth: buffer.readUInt16LE(6),
    logicalHeight: buffer.readUInt16LE(8),
    gctEntries,
    netscapeLoopRaw: null as number | null,
    frames: [] as GifFrame[],
  };
  let offset = 13 + 3 * gctEntries;
  let pending: { delayCs: number; disposal: number; transparentFlag: number; transIndex: number } | null = null;
  while (offset < buffer.length) {
    const byte = buffer[offset];
    if (byte === 0x21) {
      const label = buffer[offset + 1];
      if (label === 0xf9) {
        const packed = buffer[offset + 3];
        pending = {
          delayCs: buffer.readUInt16LE(offset + 4),
          disposal: (packed >> 2) & 7,
          transparentFlag: packed & 1,
          transIndex: buffer[offset + 6],
        };
        offset += 8;
      } else if (label === 0xff) {
        const size = buffer[offset + 2];
        const app = buffer.subarray(offset + 3, offset + 3 + size).toString('ascii');
        let cursor = offset + 3 + size;
        let first = true;
        while (buffer[cursor] !== 0) {
          if (first && app.startsWith('NETSCAPE')) result.netscapeLoopRaw = buffer.readUInt16LE(cursor + 2);
          first = false;
          cursor += 1 + buffer[cursor];
        }
        offset = cursor + 1;
      } else {
        let cursor = offset + 2;
        while (buffer[cursor] !== 0) cursor += 1 + buffer[cursor];
        offset = cursor + 1;
      }
    } else if (byte === 0x2c) {
      const packed = buffer[offset + 9];
      const lctEntries = packed & 0x80 ? 2 ** ((packed & 7) + 1) : 0;
      result.frames.push({
        left: buffer.readUInt16LE(offset + 1),
        top: buffer.readUInt16LE(offset + 3),
        width: buffer.readUInt16LE(offset + 5),
        height: buffer.readUInt16LE(offset + 7),
        delayCs: pending?.delayCs ?? -1,
        disposal: pending?.disposal ?? -1,
        transparentFlag: pending?.transparentFlag ?? -1,
        transIndex: pending?.transIndex ?? -1,
        lctEntries,
      });
      pending = null;
      offset += 10 + 3 * lctEntries + 1; // descriptor + optional local table + LZW min code size
      while (buffer[offset] !== 0) offset += 1 + buffer[offset];
      offset += 1;
    } else if (byte === 0x3b) {
      break;
    } else {
      throw new Error(`unexpected GIF byte 0x${byte.toString(16)} at ${offset}`);
    }
  }
  return result;
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert WebP to GIF"; [data-wb-run] is the WorkbenchWorkflow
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

test('webp-to-gif landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/webp-to-gif/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/webp-to-gif\/$/);
  await expect(page.getByRole('heading', { name: 'Convert WebP to GIF', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'animation-truth', 'worked-example', 'palette-alpha', 'limits-and-failures']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.wg-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // Source fixture really is the 70-byte still VP8L WebP; its probe GIF is the 170-byte still GIF89a.
  const staticWebp = await readFile(staticWebpPath);
  expect(staticWebp.length).toBe(70);
  expect(parseWebP(staticWebp).chunkTypes).toEqual(['VP8L']);
  await expect(sharp(staticWebp).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, hasAlpha: true, mediaType: 'image/webp' });
  expect(await pixel(staticWebp, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(staticWebp, 40, 8)).toEqual([0, 0, 0, 0]);
  expect(await pixel(staticWebp, 48, 24)).toEqual([32, 120, 208, 255]);

  const staticGif = await readFile(staticGifPath);
  expect(staticGif.length).toBe(170);
  const staticParsed = parseGif(staticGif);
  expect(staticParsed).toMatchObject({ logicalWidth: 64, logicalHeight: 32, gctEntries: 4, netscapeLoopRaw: null });
  expect(staticParsed.frames).toEqual([
    { left: 0, top: 0, width: 64, height: 32, delayCs: 0, disposal: 0, transparentFlag: 1, transIndex: 0, lctEntries: 0 },
  ]);
  await expect(sharp(staticGif).metadata()).resolves.toMatchObject({ format: 'gif', width: 64, height: 32, pages: 1, delay: [0], hasAlpha: true, mediaType: 'image/gif' });
  expect(await pixel(staticGif, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(staticGif, 40, 8)).toEqual([0, 0, 0, 0]);
  expect(await pixel(staticGif, 48, 24)).toEqual([32, 120, 208, 255]);

  // Animated source: VP8X/ANIM loop 3, ANMF durations 120/240 ms. Its probe GIF: NETSCAPE raw 2
  // (three total plays), GCE delays 12/24 cs, disposal 1/1, frame 2 opaque with a 2-entry LCT.
  const animatedWebp = await readFile(animatedWebpPath);
  expect(animatedWebp.length).toBe(182);
  const animatedWebpParsed = parseWebP(animatedWebp);
  expect(animatedWebpParsed.chunkTypes).toEqual(['VP8X', 'ANIM', 'ANMF', 'ANMF']);
  expect(animatedWebpParsed.vp8xFlags).toBe(0x12);
  expect(animatedWebpParsed.animLoop).toBe(3);
  expect(animatedWebpParsed.frames.map((frame) => frame.duration)).toEqual([120, 240]);
  for (const frame of animatedWebpParsed.frames) {
    expect(frame).toMatchObject({ dispose: 0, subchunks: ['VP8L'] });
  }
  expect(animatedWebpParsed.frames[0].blend).toBe(1);
  expect(animatedWebpParsed.frames[1].blend).toBe(0);
  await expect(sharp(animatedWebp).metadata()).resolves.toMatchObject({ format: 'webp', width: 64, height: 32, pages: 2, loop: 3, delay: [120, 240], hasAlpha: true, mediaType: 'image/webp' });

  const animatedGif = await readFile(animatedGifPath);
  expect(animatedGif.length).toBe(261);
  const animatedParsed = parseGif(animatedGif);
  expect(animatedParsed).toMatchObject({ logicalWidth: 64, logicalHeight: 32, gctEntries: 4, netscapeLoopRaw: 2 });
  expect(animatedParsed.frames).toEqual([
    { left: 0, top: 0, width: 64, height: 32, delayCs: 12, disposal: 1, transparentFlag: 1, transIndex: 0, lctEntries: 0 },
    { left: 0, top: 0, width: 64, height: 32, delayCs: 24, disposal: 1, transparentFlag: 0, transIndex: 0, lctEntries: 2 },
  ]);
  await expect(sharp(animatedGif).metadata()).resolves.toMatchObject({ format: 'gif', width: 64, height: 32, pages: 2, loop: 3, delay: [120, 240], hasAlpha: true, mediaType: 'image/gif' });
  expect(await pixel(animatedGif, 8, 16, 0)).toEqual([220, 36, 34, 255]);
  expect(await pixel(animatedGif, 40, 8, 0)).toEqual([0, 0, 0, 0]);
  expect(await pixel(animatedGif, 48, 24, 0)).toEqual([32, 120, 208, 255]);
  expect(await pixel(animatedGif, 8, 16, 1)).toEqual([36, 180, 90, 255]);

  // Steps quote the real controls; there is no quality field for GIF output.
  const steps = page.locator('.wg-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose WebP');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('Convert WebP to GIF');
  await expect(steps).toContainText('photo.gif');
  await expect(steps).toContainText('no quality field');
  await expect(page.getByRole('spinbutton', { name: /quality/i })).toHaveCount(0);

  // Animation section makes the frame truth prominent: animated in, animated out, cs-rounded delays,
  // total plays preserved (field = plays - 1), sub-5 ms delays rounding to zero.
  const animation = page.locator('section[aria-labelledby="animation-truth"]');
  await expect(animation).toContainText('every frame is kept');
  await expect(animation).toContainText('261-byte');
  await expect(animation).toContainText('120 ms and');
  await expect(animation).toContainText('12 and 24 centiseconds');
  await expect(animation).toContainText('NETSCAPE');
  await expect(animation).toContainText('three plays in total');
  await expect(animation).toContainText('33 ms became 3 centiseconds');
  await expect(animation).toContainText('105 ms became 11 centiseconds');
  await expect(animation).toContainText('4 ms and 0 ms');
  await expect(animation).toContainText('223 bytes');
  await expect(page.locator('a[href="/image-tools/webp-to-png/"]').first()).toBeVisible();

  // Worked example carries probe-verified dimensions, bytes, tables and pixel outcomes.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('64 × 32');
  await expect(worked).toContainText('70 bytes');
  await expect(worked).toContainText('170-byte still');
  await expect(worked).toContainText('4-entry global');
  await expect(worked).toContainText('220, 36, 34, 255');
  await expect(worked).toContainText('32, 120, 208, 255');
  await expect(worked).toContainText('157-byte');

  // Palette/transparency section: 256-entry reduction measured, alpha snap at 128, sRGB/strip.
  const palette = page.locator('section[aria-labelledby="palette-alpha"]');
  await expect(palette).toContainText('256-entry palette per frame');
  await expect(palette).toContainText('2,048 distinct colours');
  await expect(palette).toContainText('2,284-byte');
  await expect(palette).toContainText('largest opaque channel change was 19');
  await expect(palette).toContainText('alpha 127');
  await expect(palette).toContainText('alpha 128 decoded as');
  await expect(palette).toContainText('200, 40, 80, 255');
  await expect(palette).toContainText('8-bit sRGB');
  await expect(page.locator('a[href="/image-tools/gif-to-webp/"]').first()).toBeVisible();

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.wg-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('48 frames');
  await expect(details).toContainText('12 million pixels');
  await expect(details).toContainText('photo.gif');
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

test('webp-to-gif test fixture runs through the real controls: still GIF89a pixels exact, width fit', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/webp-to-gif/');
  await page.locator('input[type=file]').setInputFiles(staticWebpPath);

  // Defaults (both size fields blank): one GIF89a frame, delay 0, no loop block, pixels exact.
  const full = await convert(page, 'static.gif');
  const fullParsed = parseGif(full);
  expect(fullParsed.netscapeLoopRaw).toBeNull();
  expect(fullParsed.frames).toEqual([
    { left: 0, top: 0, width: 64, height: 32, delayCs: 0, disposal: 0, transparentFlag: 1, transIndex: 0, lctEntries: 0 },
  ]);
  const fullMeta = await sharp(full).metadata();
  expect(fullMeta).toMatchObject({ format: 'gif', width: 64, height: 32, hasAlpha: true, mediaType: 'image/gif' });
  expect(fullMeta.pages ?? 1).toBe(1);
  expect(await pixel(full, 8, 16)).toEqual([220, 36, 34, 255]);
  expect(await pixel(full, 48, 24)).toEqual([32, 120, 208, 255]);
  expect(await pixel(full, 40, 8)).toEqual([0, 0, 0, 0]);

  // Width only: fits proportionally to 32 × 16 px, zones intact at the probe samples.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'static.gif');
  const fittedParsed = parseGif(fitted);
  expect(fittedParsed).toMatchObject({ logicalWidth: 32, logicalHeight: 16, netscapeLoopRaw: null });
  expect(fittedParsed.frames).toHaveLength(1);
  expect(fittedParsed.frames[0]).toMatchObject({ width: 32, height: 16, delayCs: 0 });
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'gif', width: 32, height: 16, hasAlpha: true });
  expect(await pixel(fitted, 4, 8)).toEqual([220, 36, 34, 255]);
  expect(await pixel(fitted, 24, 12)).toEqual([32, 120, 208, 255]);
  expect(await pixel(fitted, 20, 4)).toEqual([0, 0, 0, 0]);
});

test('webp-to-gif animated fixture: animated GIF out — GIF89a, two frames at 12/24 cs, NETSCAPE loop field 2, resize per frame', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/image-tools/webp-to-gif/');
  await page.locator('input[type=file]').setInputFiles(animatedWebpPath);

  const out = await convert(page, 'animated.gif');
  // Animated container, not a still: two image frames plus a NETSCAPE loop block, unequal delays kept.
  const parsed = parseGif(out);
  expect(parsed.header).toBe('GIF89a');
  expect(parsed).toMatchObject({ logicalWidth: 64, logicalHeight: 32, netscapeLoopRaw: 2 });
  expect(parsed.frames).toHaveLength(2);
  expect(parsed.frames.map((frame) => frame.delayCs)).toEqual([12, 24]);
  expect(parsed.frames.map((frame) => frame.disposal)).toEqual([1, 1]);
  expect(parsed.frames[0]).toMatchObject({ left: 0, top: 0, width: 64, height: 32, transparentFlag: 1, transIndex: 0 });
  expect(parsed.frames[1]).toMatchObject({ left: 0, top: 0, width: 64, height: 32, transparentFlag: 0 });
  await expect(sharp(out).metadata()).resolves.toMatchObject({ format: 'gif', width: 64, height: 32, pages: 2, loop: 3, delay: [120, 240], hasAlpha: true, mediaType: 'image/gif' });

  // Both frames survive pixel-exact on this few-colour picture: frame 1 zones, frame 2 solid green.
  expect(await pixel(out, 8, 16, 0)).toEqual([220, 36, 34, 255]);
  expect(await pixel(out, 48, 24, 0)).toEqual([32, 120, 208, 255]);
  expect(await pixel(out, 40, 8, 0)).toEqual([0, 0, 0, 0]);
  expect(await pixel(out, 8, 16, 1)).toEqual([36, 180, 90, 255]);
  expect(await pixel(out, 40, 8, 1)).toEqual([36, 180, 90, 255]);
  expect(await pixel(out, 48, 24, 1)).toEqual([36, 180, 90, 255]);

  // Width only: canvas and every frame resize to 32 × 16, delays and loop unchanged, frames distinct.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('32');
  const fitted = await convert(page, 'animated.gif');
  const fittedParsed = parseGif(fitted);
  expect(fittedParsed).toMatchObject({ logicalWidth: 32, logicalHeight: 16, netscapeLoopRaw: 2 });
  expect(fittedParsed.frames.map((frame) => frame.delayCs)).toEqual([12, 24]);
  for (const frame of fittedParsed.frames) expect(frame).toMatchObject({ width: 32, height: 16 });
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'gif', width: 32, height: 16, pages: 2, loop: 3, delay: [120, 240] });
  expect(await pixel(fitted, 4, 8, 0)).toEqual([220, 36, 34, 255]);
  expect(await pixel(fitted, 20, 4, 0)).toEqual([0, 0, 0, 0]);
  expect(await pixel(fitted, 4, 8, 1)).toEqual([36, 180, 90, 255]);
  expect(await pixel(fitted, 24, 12, 1)).toEqual([36, 180, 90, 255]);
});

test('webp-to-gif refusals: non-WebP bytes named .webp are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Bytes without a RIFF/WEBP signature are refused as unreadable, not converted.
  await page.goto('/image-tools/webp-to-gif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.webp', mimeType: 'image/webp', buffer: Buffer.from('not a webp') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.gif/ })).toHaveCount(0);

  // Genuine GIF bytes under a .webp name fail the same RIFF/WEBP gate (identify returns 'gif').
  const gifBytes = await readFile(staticGifPath);
  await page.locator('input[type=file]').setInputFiles({ name: 'disguised.webp', mimeType: 'image/webp', buffer: gifBytes });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.gif/ })).toHaveCount(0);

  // Running with no file selected cannot be triggered from the tool stage: the run button sits
  // inside the generic workspace, which stays hidden until a file is chosen, so the workflow's
  // minimum-files guard is UI-unreachable here and no live no-file assertion is made (the landing
  // quotes only reachable refusals).
  await page.goto('/app/webp-to-gif/');
  await expect(runButton(page)).toBeHidden();
});

test('webp-to-gif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/webp-to-gif/');
    await expectPublicGuide(page);
    await expect(page.locator('.wg-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for webp-to-gif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/webp-to-gif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.wg-steps')).toHaveCount(0);
});
