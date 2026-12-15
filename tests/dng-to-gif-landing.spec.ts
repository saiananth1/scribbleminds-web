import { expectPublicGuide } from './public-guide';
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
// Probe (.scratch/dng-to-gif-probe/probe.mjs, repo @imagemagick/magick-wasm x86 build, mirroring
// image-codecs.ts: TIFF/DNGVersion identify, DNG-pinned ping/read with frameCount 1 and the
// use-camera-wb define, autoOrient, ICC->sRGB branch (not exercised: no ICC, already sRGB),
// strip, depth 8, resizeConversion fit-inside Lanczos, prepareOutput with NO gif branch (no
// quality/palette/dither settings as coded), GIF write + identify verify): decoded band interiors
// [255,0,95] / [0,255,0] / [0,125,255]; join columns x31 [135,73,78], x32 [0,255,161],
// x63 [85,255,0], x64 [23,115,79] at y=32; 13 distinct developed colours in total. Probe variant
// WITHOUT use-camera-wb produced identical pixels (AsShotNeutral 1,1,1), so no white-balance effect
// is claimed. Default GIF: GIF89a, 446 B, 96 × 64, one frame, 16-entry global colour table (LSD
// packed byte 0xf3), GCE packed 0 (no transparent index), decoded pixels exactly equal to the
// decoded-raw mirror (6144/6144 pixels, max channel change 0 — including the join columns, because
// 13 colours fit the palette). Width 48 -> 48 × 32 px, 455 B, 64-entry table, band centres exact.
// Browser assertions sample the same interiors/joins exactly; exact byte counts/levels are asserted
// only on the desktop-chromium project (same x86 WASM build, same code path — the bmp-to-gif
// precedent), and header/dimensions/pixels on every project (recorded in the probe log as the one
// quantity not proven identical across runtimes).
//
// Engine note: decoding/encoding is the MagickWASM worker in image-codecs.ts, not native browser
// image decode, so native DNG/GIF support does not gate the conversion result. RAW development
// in that worker is slow work, hence the generous timeout below.
const dngFixture = fileURLToPath(new URL('./fixtures/examples/dng-to-gif/bayer.dng', import.meta.url));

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

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert DNG to GIF"; [data-wb-run] is the WorkbenchWorkflow
// selector and does not exist on this page. The locator therefore accepts either attribute,
// leading with [data-wb-run] as requested.
function runButton(page: Page) {
  return page.locator('[data-wb-run], [data-run]');
}

async function convert(page: Page, filename: string) {
  await runButton(page).click();
  const link = page.getByRole('link', { name: `Download image ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 300_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('dng-to-gif landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/dng-to-gif/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/dng-to-gif\/$/);
  await expect(page.getByRole('heading', { name: 'Convert DNG to GIF', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'raw-and-palette', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.dg-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No downloadable examples, and none of the banned trust phrases in the visible guide copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = (await page.locator('.tool-marketing-stack').innerText()) ?? '';
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // The private fixture really is the repo's 12,691-byte uncompressed Bayer DNG, tags and strip included.
  const dng = await readFile(dngFixture);
  expect(dng.length).toBe(12_691);
  expect(dng.subarray(0, 4).toString('latin1')).toBe('II*\0'); // little-endian TIFF magic
  expect(dng.readUInt32LE(4)).toBe(8); // first IFD offset
  expect(dng.readUInt16LE(8)).toBe(23); // IFD0 entry count
  expect(dng.readUInt32LE(10 + 23 * 12)).toBe(0); // next IFD: none (no preview IFD chain)
  expect(tiffTag(dng, 256)?.count).toBe(1);
  expect(dng.readUInt32LE(tiffTag(dng, 256)!.at + 8)).toBe(96); // ImageWidth
  expect(dng.readUInt32LE(tiffTag(dng, 257)!.at + 8)).toBe(64); // ImageLength
  expect(dng.readUInt16LE(tiffTag(dng, 258)!.at + 8)).toBe(16); // BitsPerSample
  expect(dng.readUInt16LE(tiffTag(dng, 259)!.at + 8)).toBe(1); // Compression: uncompressed
  expect(dng.readUInt16LE(tiffTag(dng, 262)!.at + 8)).toBe(32803); // Photometric: CFA
  expect(dng.readUInt16LE(tiffTag(dng, 274)!.at + 8)).toBe(1); // Orientation
  expect([...dng.subarray(tiffTag(dng, 33422)!.at + 8, tiffTag(dng, 33422)!.at + 12)]).toEqual([0, 1, 1, 2]); // CFAPattern R,G,G,B
  expect([...dng.subarray(tiffTag(dng, 50706)!.at + 8, tiffTag(dng, 50706)!.at + 12)]).toEqual([1, 4, 0, 0]); // DNGVersion 1.4.0.0
  expect(tiffTag(dng, 330)).toBeUndefined(); // no SubIFDs tag: no preview IFD
  expect(dng.readUInt32LE(tiffTag(dng, 273)!.at + 8)).toBe(403); // StripOffsets
  expect(dng.readUInt32LE(tiffTag(dng, 279)!.at + 8)).toBe(12_288); // StripByteCounts
  const rawAt = (x: number, y: number) => dng.readUInt16LE(403 + (y * 96 + x) * 2);
  expect([rawAt(0, 0), rawAt(1, 0), rawAt(0, 1), rawAt(1, 1)]).toEqual([3600, 500, 500, 400]); // band 1 R,G,G,B samples
  expect([rawAt(32, 0), rawAt(33, 0), rawAt(33, 1)]).toEqual([620, 3400, 370]); // band 2
  expect([rawAt(64, 0), rawAt(65, 0), rawAt(65, 1)]).toEqual([400, 600, 3300]); // band 3
  // RGGB pattern: (even, even) is an R site, (even, odd) a G site — band 1
  // channel values are the same on the last rows as on the first.
  expect(rawAt(16, 62)).toBe(3600); // R site, band 1
  expect(rawAt(16, 63)).toBe(500); // G site, band 1

  // Steps quote the real controls; there is no quality or palette field for GIF output.
  const steps = page.locator('.dg-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose DNG');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('no quality field');
  await expect(steps).toContainText('Convert DNG to GIF');
  await expect(steps).toContainText('photo.gif');

  // Worked example carries the probe-verified dimensions, bytes, palette and exact pixels.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('96 × 64');
  await expect(worked).toContainText('12,691 B');
  await expect(worked).toContainText('446 B GIF89a');
  await expect(worked).toContainText('255, 0, 95');
  await expect(worked).toContainText('0, 255, 0');
  await expect(worked).toContainText('0, 125, 255');
  await expect(worked).toContainText('0, 255, 161'); // join-column blend x32 at y=32
  await expect(worked).toContainText('16-entry');
  await expect(worked).toContainText('455 B');
  await expect(worked).toContainText('48 × 32');
  await expect(page.locator('a[href="/image-tools/dng-to-png/"]').first()).toBeVisible();

  // Decode/palette section: DNGVersion-in-TIFF identification, pinned DNG read + use-camera-wb,
  // no preview IFD in the fixture, conditional colour handling, palette ceiling, unproven variants.
  const decode = page.locator('section[aria-labelledby="raw-and-palette"]');
  await expect(decode).toContainText('49 49 2A 00');
  await expect(decode).toContainText('50706');
  await expect(decode).toContainText('use-camera-wb');
  await expect(decode).toContainText('no preview IFD at all');
  await expect(decode).toContainText('autoOrient()');
  await expect(decode).toContainText('already sRGB');
  await expect(decode).toContainText('8 bits');
  await expect(decode).toContainText('256 entries');
  await expect(decode).toContainText('JPEG-compressed');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.dg-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('This file could not be read as a supported image. Choose a valid file in one of the listed formats.');
  await expect(details).toContainText('Only 8-bit RGB or RGBA TIFF files are supported. Convert this file to 8-bit RGB first and try again.');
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

test('dng-to-gif test fixture runs through the real controls: GIF89a header, dimensions, exact pixels, width fit', async ({ page }, testInfo) => {
  test.setTimeout(360_000);
  const isChromium = testInfo.project.name === 'desktop-chromium';
  await page.goto('/image-tools/dng-to-gif/');
  await page.locator('input[type=file]').setInputFiles(dngFixture);

  // Defaults (both size fields blank): dimensions unchanged, interiors and join blend exact.
  const full = await convert(page, 'bayer.gif');
  expect(full.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  expect(full.readUInt16LE(6)).toBe(96);
  expect(full.readUInt16LE(8)).toBe(64);
  if (isChromium) {
    // Strict on Chromium only (see engine note above): exact probe byte count and table size.
    expect(full.length).toBe(446);
    expect(full[10]).toBe(0xf3); // GCT present, 2^((0xf3 & 7) + 1) = 16 entries
  }
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'gif', width: 96, height: 64, pages: 1, hasAlpha: false, isPalette: true });
  expect(await pixel(full, 16, 32)).toEqual([255, 0, 95, 255]);
  expect(await pixel(full, 48, 32)).toEqual([0, 255, 0, 255]);
  expect(await pixel(full, 80, 32)).toEqual([0, 125, 255, 255]);
  expect(await pixel(full, 32, 32)).toEqual([0, 255, 161, 255]); // join blend kept exactly (13 colours fit)

  // Width only: fits proportionally to 48 × 32 px; band centres stay exact.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('48');
  const fitted = await convert(page, 'bayer.gif');
  expect(fitted.subarray(0, 6).toString('ascii')).toBe('GIF89a');
  if (isChromium) {
    expect(fitted.length).toBe(455);
    expect(fitted[10]).toBe(0xf5); // GCT present, 2^((0xf5 & 7) + 1) = 64 entries
  }
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'gif', width: 48, height: 32, pages: 1 });
  expect(await pixel(fitted, 8, 16)).toEqual([255, 0, 95, 255]);
  expect(await pixel(fitted, 24, 16)).toEqual([0, 255, 0, 255]);
  expect(await pixel(fitted, 40, 16)).toEqual([0, 125, 255, 255]);
});

test('dng-to-gif refusals: bad bytes and PNG bytes named .dng are refused with no download', async ({ page }) => {
  test.setTimeout(360_000);

  // Plain text named .dng has no TIFF header and fails identification as unreadable.
  await page.goto('/image-tools/dng-to-gif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.dng', mimeType: 'image/x-adobe-dng', buffer: Buffer.from('not a dng file at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.gif/ })).toHaveCount(0);

  // Genuine PNG bytes named .dng identify as PNG, not the expected DNG, and get the same refusal.
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
  await page.goto('/image-tools/dng-to-gif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.dng', mimeType: 'image/x-adobe-dng', buffer: png });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.gif/ })).toHaveCount(0);

  // A synthetic TIFF header (header bytes only, no image data) with CFA photometric and 16-bit
  // samples but no DNGVersion tag is not identified as DNG; the TIFF survey routes it to the
  // 8-bit TIFF refusal instead of the generic unreadable message.
  const header = Buffer.alloc(8 + 2 + 4 * 12 + 4);
  header.write('II*\0', 0, 'latin1');
  header.writeUInt32LE(8, 4);
  header.writeUInt16LE(4, 8);
  const entries: Array<[number, number, number, number]> = [
    [256, 4, 1, 96],
    [257, 4, 1, 64],
    [258, 3, 1, 16],
    [262, 3, 1, 32803],
  ];
  entries.forEach(([tag, type, count, value], i) => {
    const at = 10 + i * 12;
    header.writeUInt16LE(tag, at);
    header.writeUInt16LE(type, at + 2);
    header.writeUInt32LE(count, at + 4);
    if (type === 3) header.writeUInt16LE(value, at + 8);
    else header.writeUInt32LE(value, at + 8);
  });
  await page.goto('/image-tools/dng-to-gif/');
  await page.locator('input[type=file]').setInputFiles({ name: 'cfa.dng', mimeType: 'image/x-adobe-dng', buffer: header });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Only 8-bit RGB or RGBA TIFF files are supported. Convert this file to 8-bit RGB first and try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.gif/ })).toHaveCount(0);

  // Dropped as UI-unreachable (no live assertion):
  // - the shared 'sequence' refusal can only trigger when sequence bytes (avis/acTL brands) are
  //   misnamed .dng; the input stage accepts only .dng names/DNG mime types, and the message text
  //   refers to still PNG/AVIF/HEIC images, not to DNG input, so no DNG path reaches it.
  // - running with no file selected cannot be triggered from the tool stage: the run button sits
  //   inside the workspace, which stays hidden until a file is chosen, so the workflow's
  //   minimum-files guard is UI-unreachable here (the landing quotes only reachable refusals).
  await page.goto('/app/dng-to-gif/');
  await expect(runButton(page)).toBeHidden();
});

test('dng-to-gif landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/dng-to-gif/');
    await expectPublicGuide(page);
    await expect(page.locator('.dg-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for dng-to-gif stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/dng-to-gif/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dg-steps')).toHaveCount(0);
});
