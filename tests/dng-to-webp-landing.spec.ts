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
// Probe (.scratch/dng-to-webp-probe/probe.mjs, repo @imagemagick/magick-wasm x86 build, mirroring
// image-codecs.ts: TIFF/DNGVersion identify, DNG-pinned ping/read with frameCount 1 and the
// use-camera-wb define only, autoOrient, ICC->sRGB branch (not exercised: no ICC, already sRGB),
// strip, depth 8, resizeConversion fit-inside, prepareOutput WebP exactly — image.quality =
// quality ?? 100, lossless define only when quality is undefined, method 3, no alpha removal —
// plus RIFF/WEBP verifyOutput): developed band interiors [255,0,95] / [0,255,0] / [0,125,255];
// join columns at y=32 x31 [135,73,78], x32 [0,255,161], x63 [85,255,0], x64 [23,115,79].
// Variant WITHOUT use-camera-wb produced identical pixels (AsShotNeutral 1,1,1).
// Blank quality -> 142 B WebP, VP8L chunk, 96 × 64, no alpha, every pixel identical to the
// developed mirror (max difference 0, 6144/6144 pixels equal). Width 48 blank -> 48 × 32 px,
// 292 B VP8L, band centres unchanged. Typed quality 75 -> 258 B WebP starting "VP8 " (lossy):
// band centres moved by at most 1, interior maximum 10 away from the join columns, but the
// eight join columns (x30–33, x62–65) reached a maximum change of 100 (whole-picture mean
// 2.683 per channel). Typed quality 100 -> 506 B "VP8 ", interior maximum 3 but join maximum
// still 99: a typed 100 is the lossy encoder, not a lossless switch. Exact encoded byte counts
// are probe measurements for this flat picture and are quoted on the landing, not asserted
// byte-for-byte here; the live runs assert chunk, dimensions and pixels instead.
//
// Engine note: decoding/encoding is the MagickWASM worker in image-codecs.ts, not native browser
// image decode, so native WebP/DNG support does not gate the conversion result. RAW development
// in that worker is slow work, hence the generous timeouts below.
const dngFixture = fileURLToPath(new URL('./fixtures/examples/dng-to-webp/bayer.dng', import.meta.url));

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

// Probe-proven lossy tolerance: at typed quality 75 the largest per-channel deviation away
// from the join columns was 10 (band centres themselves moved by at most 1); the join columns
// reached 100 and are never asserted tightly. Sampled live pixels are band interiors only.
const TOL = 10;
async function expectPixelWithin(buffer: Buffer, x: number, y: number, expected: number[]) {
  const got = await pixel(buffer, x, y);
  for (let channel = 0; channel < 4; channel += 1) {
    expect(Math.abs(got[channel] - expected[channel]), `pixel ${x},${y} channel ${channel}: got ${got}, expected ~${expected}`).toBeLessThanOrEqual(TOL);
  }
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert DNG to WebP"; [data-wb-run] is the WorkbenchWorkflow
// selector and does not exist on this page. The locator therefore accepts either attribute,
// leading with [data-wb-run] as requested.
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

test('dng-to-webp landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/dng-to-webp/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/dng-to-webp\/$/);
  await expect(page.getByRole('heading', { name: 'Convert DNG to WebP', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'webp-quality', 'dng-raw-decode', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.dw-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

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

  // Steps quote the real controls; blank quality is lossless, any typed value (100 included) is lossy.
  const steps = page.locator('.dw-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose DNG');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('WebP quality');
  await expect(steps).toContainText('lossless');
  await expect(steps).toContainText('100 included');
  await expect(steps).toContainText('Convert DNG to WebP');
  await expect(steps).toContainText('photo.webp');

  // Worked example carries the probe-verified dimensions, bytes, chunks and deviation split.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('96 × 64');
  await expect(worked).toContainText('12,691 B');
  await expect(worked).toContainText('142 B');
  await expect(worked).toContainText('VP8L');
  await expect(worked).toContainText('255, 0, 95');
  await expect(worked).toContainText('135, 73, 78'); // join-column blend x31 at y=32
  await expect(worked).toContainText('48 × 32');
  await expect(worked).toContainText('292 B');
  await expect(worked).toContainText('258 B');
  await expect(worked).toContainText('VP8');
  await expect(worked).toContainText('largest channel change was 10');
  await expect(worked).toContainText('reached 100');
  await expect(worked).toContainText('506 B');
  await expect(worked).toContainText('join maximum was still 99');

  // Quality section: blank means lossless (VP8L), typed (even 100) means lossy (VP8), method 3.
  const quality = page.locator('section[aria-labelledby="webp-quality"]');
  await expect(quality).toContainText('quality ?? 100');
  await expect(quality).toContainText('typed-100 run');
  await expect(quality).toContainText('still lost up to 99');
  await expect(quality).toContainText('method');
  await expect(quality).toContainText('8-bit sRGB');
  await expect(page.locator('a[href="/image-tools/dng-to-png/"]').first()).toBeVisible();

  // Decode section: DNGVersion-in-TIFF identification, pinned DNG read + use-camera-wb,
  // no preview IFD in the fixture, conditional colour handling, unproven DNG variants.
  const decode = page.locator('section[aria-labelledby="dng-raw-decode"]');
  await expect(decode).toContainText('49 49 2A 00');
  await expect(decode).toContainText('50706');
  await expect(decode).toContainText('use-camera-wb');
  await expect(decode).toContainText('no preview IFD present');
  await expect(decode).toContainText('autoOrient()');
  await expect(decode).toContainText('already sRGB');
  await expect(decode).toContainText('depth 8');
  await expect(decode).toContainText('JPEG-compressed');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.dw-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('photo.webp');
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

test('dng-to-webp test fixture runs through the real controls: blank-quality VP8L exact, width fit exact, typed quality 75 lossy within probe tolerance', async ({ page }) => {
  test.setTimeout(360_000);
  await page.goto('/image-tools/dng-to-webp/');
  await page.locator('input[type=file]').setInputFiles(dngFixture);

  // Defaults (size and quality blank): lossless VP8L, dimensions unchanged, every sampled
  // pixel exact against the developed mirror — interiors and join columns alike.
  const full = await convert(page, 'bayer.webp');
  expect(full.subarray(0, 4).toString('ascii')).toBe('RIFF');
  expect(full.subarray(8, 12).toString('ascii')).toBe('WEBP');
  expect(full.subarray(12, 16).toString('ascii')).toBe('VP8L');
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'webp', width: 96, height: 64, hasAlpha: false });
  expect(await pixel(full, 16, 32)).toEqual([255, 0, 95, 255]);
  expect(await pixel(full, 48, 32)).toEqual([0, 255, 0, 255]);
  expect(await pixel(full, 80, 32)).toEqual([0, 125, 255, 255]);
  expect(await pixel(full, 31, 32)).toEqual([135, 73, 78, 255]); // join blend, still exact losslessly
  expect(await pixel(full, 32, 32)).toEqual([0, 255, 161, 255]);
  expect(await pixel(full, 63, 32)).toEqual([85, 255, 0, 255]);
  expect(await pixel(full, 64, 32)).toEqual([23, 115, 79, 255]);

  // Width only (quality still blank): fits proportionally to 48 × 32 px, VP8L, centres exact.
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('48');
  const fitted = await convert(page, 'bayer.webp');
  expect(fitted.subarray(12, 16).toString('ascii')).toBe('VP8L');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'webp', width: 48, height: 32, hasAlpha: false });
  expect(await pixel(fitted, 8, 16)).toEqual([255, 0, 95, 255]);
  expect(await pixel(fitted, 24, 16)).toEqual([0, 255, 0, 255]);
  expect(await pixel(fitted, 40, 16)).toEqual([0, 125, 255, 255]);

  // Typed quality 75: lossy "VP8 " chunk. Assert the probe-proven tolerance, not exact lossy
  // bytes: band centres within the probe interior maximum of 10 per channel, while a join
  // pixel moves by more than 16 in at least one channel (probe: 81, 30 and 62 at (32, 32)).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('');
  await page.getByLabel(/WebP quality/i).fill('75');
  const lossy = await convert(page, 'bayer.webp');
  expect(lossy.subarray(12, 16).toString('ascii')).toBe('VP8 ');
  await expect(sharp(lossy).metadata()).resolves.toMatchObject({ format: 'webp', width: 96, height: 64, hasAlpha: false });
  await expectPixelWithin(lossy, 16, 32, [255, 0, 95, 255]);
  await expectPixelWithin(lossy, 48, 32, [0, 255, 0, 255]);
  await expectPixelWithin(lossy, 80, 32, [0, 125, 255, 255]);
  const joinGot = await pixel(lossy, 32, 32);
  const joinDev = Math.max(...joinGot.map((value, channel) => Math.abs(value - [0, 255, 161, 255][channel])));
  expect(joinDev).toBeGreaterThan(16);
});

test('dng-to-webp refusals: bad bytes and PNG bytes named .dng are refused with no download', async ({ page }) => {
  test.setTimeout(360_000);

  // Plain text named .dng has no TIFF header and fails identification as unreadable.
  await page.goto('/image-tools/dng-to-webp/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.dng', mimeType: 'image/x-adobe-dng', buffer: Buffer.from('not a dng file at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.webp/ })).toHaveCount(0);

  // Genuine PNG bytes named .dng identify as PNG, not the expected DNG, and get the same refusal.
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
  await page.goto('/image-tools/dng-to-webp/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.dng', mimeType: 'image/x-adobe-dng', buffer: png });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.webp/ })).toHaveCount(0);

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
  await page.goto('/image-tools/dng-to-webp/');
  await page.locator('input[type=file]').setInputFiles({ name: 'cfa.dng', mimeType: 'image/x-adobe-dng', buffer: header });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Only 8-bit RGB or RGBA TIFF files are supported. Convert this file to 8-bit RGB first and try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.webp/ })).toHaveCount(0);

  // Dropped as UI-unreachable (no live assertion):
  // - the shared 'sequence' refusal can only trigger when sequence bytes (avis/acTL brands) are
  //   misnamed .dng; the input stage accepts only .dng names/DNG mime types, and the message text
  //   refers to still PNG/AVIF/HEIC images, not to DNG input, so no DNG path reaches it.
  // - running with no file selected cannot be triggered from the tool stage: the run button sits
  //   inside the workspace, which stays hidden until a file is chosen, so the workflow's
  //   minimum-files guard is UI-unreachable here (the landing quotes only reachable refusals).
  await page.goto('/app/dng-to-webp/');
  await expect(runButton(page)).toBeHidden();
});

test('dng-to-webp landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/dng-to-webp/');
    await expectPublicGuide(page);
    await expect(page.locator('.dw-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for dng-to-webp stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/dng-to-webp/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dw-steps')).toHaveCount(0);
});
