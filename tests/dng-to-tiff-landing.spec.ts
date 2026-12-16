import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixture (copied unchanged from the repo's existing tests/fixtures/image-tools/bayer.dng — a real
// DNG, sha256 af0931db… — never served by the landing): 12,691 B, little-endian TIFF, single IFD0
// (offset 8, 23 entries, next IFD 0, no SubIFD/preview), DNGVersion tag 50706 bytes 1,4,0,0,
// 96 × 64, 16-bit, Compression 1, Photometric 32803 (CFA), pattern 2 × 2 [0,1,1,2] (R,G,G,B),
// Orientation 1, WhiteLevel 4095, strip offset 403 / 12,288 B. Raw CFA bands (constant all rows):
// x0–31 R3600 G500 B400; x32–63 R620 G3400 B370; x64–95 R400 G600 B3300.
// Probe (.scratch/dng-to-tiff-probe/probe.mjs, repo @imagemagick/magick-wasm x86 build, mirroring
// image-codecs.ts: TIFF/DNGVersion identify, DNG-pinned ping/read with frameCount 1 and the
// use-camera-wb define, autoOrient, ICC->sRGB branch (not exercised: no ICC, already sRGB), strip,
// depth 8, resizeConversion fit-inside Lanczos, prepareOutput TIFF sets CompressionMethod.Zip only):
// decoded band interiors [255,0,95] / [0,255,0] / [0,125,255]; join columns x31 [135,73,78],
// x32 [0,255,161], x63 [85,255,0], x64 [23,115,79] at y=32. Probe variant WITHOUT use-camera-wb
// produced identical pixels (0 of 6,144 differed), so no white-balance effect is claimed. Default
// TIFF 528 B, 96 × 64, one page: Compression 8, Predictor 2, BitsPerSample 8/8/8, SamplesPerPixel 3,
// Photometric 2, StripByteCounts 252, no ExtraSamples tag, no DNG tag (50706) in the output IFD, and
// pixels pixel-for-pixel identical to the decoded mirror (maxAbs 0, 0 of 6,144 differed) — the ZIP
// write is lossless after developing, unlike the AVIF sibling. Width 48 -> 48 × 32 px, 622 B,
// StripByteCounts 345, band centres unchanged. Probe identifier mirrors also pinned the routing:
// a plain 8-bit RGB TIFF header identifies 'tiff' and (photometric 2, 8-bit) gets NO variant, so the
// worker refuses it with the generic invalid message, while a CFA/16-bit header with no DNGVersion
// surveys non-RGB/>8-bit and gets 'tiffVariant' — both refusals are replayed live below.
//
// Browser-equality note: the Node probe does not by itself prove the in-browser Worker writes
// byte-identical output, so no stored expected TIFF is compared byte-for-byte. The desktop-chromium
// project asserts byte length strictly (528 / 622, the same Chromium-strict treatment of encoded
// length as bmp-to-tiff-landing.spec.ts); every project asserts TIFF header, directory tags, format,
// dimensions and exact pixels.
//
// Engine note: decoding/encoding is the MagickWASM worker in image-codecs.ts, not native browser
// image decode, so native DNG/TIFF support does not gate the conversion result. RAW development in
// that worker is slow work, hence the generous timeouts below.
const dngFixture = fileURLToPath(new URL('./fixtures/examples/dng-to-tiff/bayer.dng', import.meta.url));

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
];

// Little-endian IFD0 entry lookup for the fixture self-checks.
function tiffTag(bytes: Buffer, tag: number) {
  const count = bytes.readUInt16LE(8);
  for (let i = 0; i < count; i++) {
    const e = 10 + i * 12;
    if (bytes.readUInt16LE(e) === tag) return { type: bytes.readUInt16LE(e + 2), count: bytes.readUInt32LE(e + 4), at: e };
  }
  return undefined;
}

// Minimal TIFF IFD reader (little- or big-endian) for the tags this conversion writes.
function tiffTags(bytes: Buffer) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  const readShort = (at: number) => view.getUint16(at, le);
  const readLong = (at: number) => view.getUint32(at, le);
  const tags = new Map<number, number[]>();
  let pages = 0;
  let next = readLong(4);
  while (next >= 8 && next + 2 <= bytes.length && pages < 10) {
    const count = readShort(next);
    pages += 1;
    for (let entry = next + 2; entry < next + 2 + count * 12; entry += 12) {
      const tag = readShort(entry);
      const type = readShort(entry + 2);
      const total = readLong(entry + 4);
      const values: number[] = [];
      if (type === 3) {
        if (total <= 2) values.push(...[readShort(entry + 8), readShort(entry + 10)].slice(0, total));
        else {
          const at = readLong(entry + 8);
          for (let i = 0; i < total; i += 1) values.push(readShort(at + i * 2));
        }
      } else if (type === 4 && total === 1) values.push(readLong(entry + 8));
      else if (type === 1 && total === 1) values.push(view.getUint8(entry + 8));
      if (values.length) tags.set(tag, values);
    }
    next = readLong(next + 2 + count * 12);
    if (next === 0) break;
  }
  return { pages, tags };
}

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// This slug is a BrowserWorkflow tool (conversionDefinition sets workflow 'browser'), so the run
// button carries data-run and the label "Convert DNG to TIFF"; [data-wb-run] is the
// WorkbenchWorkflow selector and does not exist on this page. The locator therefore accepts either
// attribute, leading with [data-wb-run] as requested.
function runButton(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

async function convert(page: Page, filename: string) {
  await runButton(page).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 240_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

// Synthetic TIFF header (header bytes only, no image data) for the routing refusals: the identifier
// and survey read IFD0 tags only, so no pixel rows are needed to reach either refusal.
function synthTiffHeader(photometric: number, bits: number) {
  const header = Buffer.alloc(8 + 2 + 4 * 12 + 4);
  header.write('II*\0', 0, 'latin1');
  header.writeUInt32LE(8, 4);
  header.writeUInt16LE(4, 8);
  const entries: Array<[number, number, number, number]> = [
    [256, 4, 1, 96],
    [257, 4, 1, 64],
    [258, 3, 1, bits],
    [262, 3, 1, photometric],
  ];
  entries.forEach(([tag, type, count, value], i) => {
    const at = 10 + i * 12;
    header.writeUInt16LE(tag, at);
    header.writeUInt16LE(type, at + 2);
    header.writeUInt32LE(count, at + 4);
    if (type === 3) header.writeUInt16LE(value, at + 8);
    else header.writeUInt32LE(value, at + 8);
  });
  return header;
}

test('dng-to-tiff landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/dng-to-tiff/');
});

test('dng-to-tiff test fixture runs through the real controls: TIFF header/tags, dimensions, exact pixels, width fit', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/dng-to-tiff/');
  await page.locator('input[type=file]').setInputFiles(dngFixture);

  // Defaults (both size fields blank): dimensions unchanged, one ZIP-compressed RGB page,
  // band interiors and join blends exact (the probe TIFF matched the developed mirror everywhere).
  const full = await convert(page, 'bayer.tiff');
  expect(['II', 'MM']).toContain(full.subarray(0, 2).toString('ascii'));
  expect(full.readUInt16LE(2) === 42 || full.readUInt16BE(2) === 42).toBe(true);
  if (isChromium) expect(full.length).toBe(528);
  const fullSurvey = tiffTags(full);
  expect(fullSurvey.pages).toBe(1);
  expect(fullSurvey.tags.get(256)).toEqual([96]); // ImageWidth
  expect(fullSurvey.tags.get(257)).toEqual([64]); // ImageLength
  expect(fullSurvey.tags.get(258)).toEqual([8, 8, 8]); // BitsPerSample
  expect(fullSurvey.tags.get(259)).toEqual([8]); // Compression: ZIP/Deflate
  expect(fullSurvey.tags.get(262)).toEqual([2]); // Photometric: RGB, not CFA 32803
  expect(fullSurvey.tags.get(277)).toEqual([3]); // SamplesPerPixel
  expect(fullSurvey.tags.get(279)).toEqual([252]); // StripByteCounts
  expect(fullSurvey.tags.get(317)).toEqual([2]); // Predictor
  expect(fullSurvey.tags.has(338)).toBe(false); // no ExtraSamples: developed CFA has no alpha
  expect(fullSurvey.tags.has(50706)).toBe(false); // DNGVersion not carried into the output
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'tiff', width: 96, height: 64, pages: 1, hasAlpha: false });
  expect(await pixel(full, 16, 32)).toEqual([255, 0, 95, 255]);
  expect(await pixel(full, 48, 32)).toEqual([0, 255, 0, 255]);
  expect(await pixel(full, 80, 32)).toEqual([0, 125, 255, 255]);
  expect(await pixel(full, 31, 32)).toEqual([135, 73, 78, 255]);
  expect(await pixel(full, 64, 32)).toEqual([23, 115, 79, 255]);
  expect(await pixel(full, 0, 0)).toEqual([255, 0, 95, 255]);
  expect(await pixel(full, 95, 63)).toEqual([0, 125, 255, 255]);

  // Width only: fits proportionally to 48 × 32 px; band-centre pixels unchanged, tags keep shape.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('48');
  const fitted = await convert(page, 'bayer.tiff');
  if (isChromium) expect(fitted.length).toBe(622);
  const fittedSurvey = tiffTags(fitted);
  expect(fittedSurvey.pages).toBe(1);
  expect(fittedSurvey.tags.get(256)).toEqual([48]);
  expect(fittedSurvey.tags.get(257)).toEqual([32]);
  expect(fittedSurvey.tags.get(259)).toEqual([8]); // Compression stays ZIP after resize
  expect(fittedSurvey.tags.get(262)).toEqual([2]);
  expect(fittedSurvey.tags.get(277)).toEqual([3]);
  expect(fittedSurvey.tags.get(279)).toEqual([345]);
  expect(fittedSurvey.tags.get(317)).toEqual([2]); // Predictor
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'tiff', width: 48, height: 32, pages: 1, hasAlpha: false });
  expect(await pixel(fitted, 8, 16)).toEqual([255, 0, 95, 255]);
  expect(await pixel(fitted, 24, 16)).toEqual([0, 255, 0, 255]);
  expect(await pixel(fitted, 40, 16)).toEqual([0, 125, 255, 255]);
  expect(await pixel(fitted, 47, 31)).toEqual([0, 125, 255, 255]);

  // The "settings" refusal (Width/Height not a whole number in 1–4,096), the encode, timeout and
  // worker-start refusals are quoted in the landing details but not replayed live: the sibling
  // specs reach no verified control path for them, so they are dropped here rather than guessed
  // at. Running with no file selected is likewise UI-unreachable: the run button sits inside the
  // workspace, hidden until a file is chosen (asserted in the refusals test below).
});

test('dng-to-tiff refusals: bad bytes, PNG-as-.dng, a plain RGB TIFF and a CFA TIFF without DNGVersion are refused with no download', async ({ page }) => {
  test.setTimeout(300_000);

  // Plain text named .dng has no TIFF header and fails identification as unreadable.
  await page.goto('/image-tools/dng-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.dng', mimeType: 'image/x-adobe-dng', buffer: Buffer.from('not a dng file at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // Genuine PNG bytes named .dng identify as PNG, not the expected DNG, and get the same refusal.
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
  await page.goto('/image-tools/dng-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.dng', mimeType: 'image/x-adobe-dng', buffer: png });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // A plain 8-bit RGB TIFF (Photometric 2, no DNGVersion) renamed .dng identifies as 'tiff', not
  // the expected 'dng'; its survey carries no variant, so the worker refuses it with the generic
  // invalid message rather than converting or the 8-bit TIFF message. (Probe-pinned routing.)
  await page.goto('/image-tools/dng-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'plain.dng', mimeType: 'image/x-adobe-dng', buffer: synthTiffHeader(2, 8) });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // A synthetic TIFF header (header bytes only, no image data) with CFA photometric and 16-bit
  // samples but no DNGVersion tag is not identified as DNG; the TIFF survey routes it to the
  // 8-bit TIFF refusal instead of the generic unreadable message.
  await page.goto('/image-tools/dng-to-tiff/');
  await page.locator('input[type=file]').setInputFiles({ name: 'cfa.dng', mimeType: 'image/x-adobe-dng', buffer: synthTiffHeader(32803, 16) });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Only 8-bit RGB or RGBA TIFF files are supported. Convert this file to 8-bit RGB first and try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.tiff/ })).toHaveCount(0);

  // Dropped as UI-unreachable (no live assertion):
  // - the shared 'sequence' refusal can only trigger when sequence bytes (avis/acTL brands) are
  //   misnamed .dng; the input stage accepts only .dng names/DNG mime types, and the message text
  //   refers to still PNG/AVIF/HEIC images, not to DNG input, so no DNG path reaches it.
  // - running with no file selected cannot be triggered from the tool stage: the run button sits
  //   inside the workspace, which stays hidden until a file is chosen, so the workflow's
  //   minimum-files guard is UI-unreachable here (the landing quotes only reachable refusals).
  await page.goto('/app/dng-to-tiff/');
  await expect(runButton(page)).toBeHidden();
});

test('dng-to-tiff landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/dng-to-tiff/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for dng-to-tiff stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/dng-to-tiff/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dt-steps')).toHaveCount(0);
});
