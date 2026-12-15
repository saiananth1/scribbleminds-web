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
// Probe (.scratch/dng-to-png-probe/probe.mjs, repo @imagemagick/magick-wasm x86 build, mirroring
// image-codecs.ts: TIFF/DNGVersion identify, DNG-pinned ping/read with frameCount 1 and the
// use-camera-wb define, autoOrient, ICC->sRGB branch (not exercised: no ICC, already sRGB),
// strip, depth 8, resizeConversion fit-inside, prepareOutput with NO png branch (no quality, no
// alpha removal), PNG write + identify verify): developed band interiors
// [255,0,95] / [0,255,0] / [0,125,255]; join columns x31 [135,73,78], x32 [0,255,161],
// x63 [85,255,0], x64 [23,115,79] at y=32. Probe variant WITHOUT use-camera-wb produced identical
// pixels (maxAbs 0, 0/6144 differing; AsShotNeutral 1,1,1), so no white-balance effect is claimed.
// Default PNG 192 B, 96 × 64, 3 channels, no alpha; the final PNG matched a separately developed
// reference read pixel for pixel (maxAbs 0, 0/6144 differing) — PNG is lossless for the developed
// pixels, which is a narrower claim than a lossless copy of the DNG. Width 48 -> 48 × 32 px,
// 415 B, sampled centres (8,16)/(24,16)/(40,16) still the three band colours exactly.
// Browser assertions therefore use EXACT pixels (no tolerance), including the join columns: exact
// encoded byte counts are not asserted (probe lengths recorded above, not proven identical across
// runtimes). There is no quality field for this pair: image-tool.ts adds quality only for
// jpg/webp/avif, and prepareOutput has no png branch.
//
// Engine note: decoding/encoding is the MagickWASM worker in image-codecs.ts, not native browser
// image decode, so native DNG/PNG support does not gate the conversion result. RAW development
// in that worker is slow work, hence the generous timeouts below.
const dngFixture = fileURLToPath(new URL('./fixtures/examples/dng-to-png/bayer.dng', import.meta.url));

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

// Exact probe pixels: PNG adds no loss after development, so browser samples (interiors AND the
// demosaic join columns) must equal the probe values channel for channel, alpha 255 included.
async function expectPixelExact(buffer: Buffer, x: number, y: number, expected: number[]) {
  expect(await pixel(buffer, x, y), `pixel ${x},${y}`).toEqual(expected);
}

// This slug is a BrowserWorkflow tool (imageDefinition sets workflow 'browser'), so the run button
// carries data-run and the label "Convert DNG to PNG"; [data-wb-run] is the WorkbenchWorkflow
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

test('dng-to-png landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/dng-to-png/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/dng-to-png\/$/);
  await expect(page.getByRole('heading', { name: 'Convert DNG to PNG', level: 1 })).toBeVisible();

  // Section shell: focusable headings, back-to-tool link, technical detail closed.
  for (const id of ['convert-steps', 'worked-example', 'lossless-after-development', 'dng-identification', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  expect(await page.locator('.dp-technical').evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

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

  // Steps quote the real controls, including the missing PNG quality field.
  const steps = page.locator('.dp-steps');
  await expect(steps).toContainText('Source image');
  await expect(steps).toContainText('Choose DNG');
  await expect(steps).toContainText('Width (px)');
  await expect(steps).toContainText('Height (px)');
  await expect(steps).toContainText('no quality field for PNG');
  await expect(steps).toContainText('Convert DNG to PNG');
  await expect(steps).toContainText('photo.png');

  // Worked example carries the probe-verified dimensions, bytes, interiors and join blends.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('96 × 64');
  await expect(worked).toContainText('12,691 B');
  await expect(worked).toContainText('192 B PNG');
  await expect(worked).toContainText('255, 0, 95');
  await expect(worked).toContainText('0, 255, 0');
  await expect(worked).toContainText('0, 125, 255');
  await expect(worked).toContainText('135, 73, 78'); // join-column blend x31 at y=32
  await expect(worked).toContainText('0, 255, 161'); // join-column blend x32
  await expect(worked).toContainText('85, 255, 0'); // join-column blend x63
  await expect(worked).toContainText('23, 115, 79'); // join-column blend x64
  await expect(worked).toContainText('maximum channel difference 0');
  await expect(worked).toContainText('48 × 32');
  await expect(worked).toContainText('415 B');

  // Lossless-after-development honesty: PNG branch is a no-op in code, development spends the
  // latitude, colour/orientation branches conditional, smaller-file sibling linked.
  const lossless = page.locator('section[aria-labelledby="lossless-after-development"]');
  await expect(lossless).toContainText('no branch for PNG');
  await expect(lossless).toContainText('3 channels');
  await expect(lossless).toContainText('depth 8');
  await expect(lossless).toContainText('autoOrient()');
  await expect(lossless).toContainText('already reported sRGB');
  await expect(lossless).toContainText('not a lossless copy');
  await expect(lossless.locator('a[href="/image-tools/dng-to-jpg/"]')).toBeVisible();

  // Identification section: DNGVersion-in-TIFF, pinned DNG read + use-camera-wb with zero proven
  // effect, no preview IFD in the fixture, unproven DNG variants.
  const decode = page.locator('section[aria-labelledby="dng-identification"]');
  await expect(decode).toContainText('49 49 2A 00');
  await expect(decode).toContainText('50706');
  await expect(decode).toContainText('use-camera-wb');
  await expect(decode).toContainText('no preview IFD at all');
  await expect(decode).toContainText('AsShotNeutral');
  await expect(decode).toContainText('JPEG-compressed');

  // Limits and refusals live in closed detail until opened, then quote the real messages.
  const details = page.locator('.dp-technical');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').press('Enter');
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('16 MB');
  await expect(details).toContainText('4,096 px');
  await expect(details).toContainText('12.5 megapixels');
  await expect(details).toContainText('12,500,000');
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

test('dng-to-png test fixture runs through the real controls: exact PNG dimensions and pixels, width fit', async ({ page }) => {
  test.setTimeout(360_000);
  await page.goto('/image-tools/dng-to-png/');
  await page.locator('input[type=file]').setInputFiles(dngFixture);

  // Blank size: PNG is lossless after development, so every sampled pixel — interiors and the
  // four demosaic join columns — must equal the probe values exactly (maxAbs 0 in the probe).
  const full = await convert(page, 'bayer.png');
  expect([...full.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); // PNG signature
  await expect(sharp(full).metadata()).resolves.toMatchObject({ format: 'png', width: 96, height: 64, hasAlpha: false });
  await expectPixelExact(full, 16, 32, [255, 0, 95, 255]);
  await expectPixelExact(full, 48, 32, [0, 255, 0, 255]);
  await expectPixelExact(full, 80, 32, [0, 125, 255, 255]);
  await expectPixelExact(full, 31, 32, [135, 73, 78, 255]);
  await expectPixelExact(full, 32, 32, [0, 255, 161, 255]);
  await expectPixelExact(full, 63, 32, [85, 255, 0, 255]);
  await expectPixelExact(full, 64, 32, [23, 115, 79, 255]);

  // Width only: fits proportionally to 48 × 32 px; sampled centres still equal the band colours
  // exactly in the probe (fitted join-zone pixels are Lanczos values and are not sampled here).
  await page.getByRole('spinbutton', { name: 'Width (px)', exact: true }).fill('48');
  const fitted = await convert(page, 'bayer.png');
  await expect(sharp(fitted).metadata()).resolves.toMatchObject({ format: 'png', width: 48, height: 32, hasAlpha: false });
  await expectPixelExact(fitted, 8, 16, [255, 0, 95, 255]);
  await expectPixelExact(fitted, 24, 16, [0, 255, 0, 255]);
  await expectPixelExact(fitted, 40, 16, [0, 125, 255, 255]);
});

test('dng-to-png refusals: bad bytes and PNG-as-.dng are refused with no download', async ({ page }) => {
  test.setTimeout(360_000);

  // Plain text named .dng has no TIFF header and fails identification as unreadable.
  await page.goto('/image-tools/dng-to-png/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.dng', mimeType: 'image/x-adobe-dng', buffer: Buffer.from('not a dng file at all') });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.png/ })).toHaveCount(0);

  // Genuine PNG bytes named .dng identify as PNG, not the expected DNG, and get the same refusal.
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
  await page.goto('/image-tools/dng-to-png/');
  await page.locator('input[type=file]').setInputFiles({ name: 'fake.dng', mimeType: 'image/x-adobe-dng', buffer: png });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'This file could not be read as a supported image. Choose a valid file in one of the listed formats.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.png/ })).toHaveCount(0);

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
  await page.goto('/image-tools/dng-to-png/');
  await page.locator('input[type=file]').setInputFiles({ name: 'cfa.dng', mimeType: 'image/x-adobe-dng', buffer: header });
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Only 8-bit RGB or RGBA TIFF files are supported. Convert this file to 8-bit RGB first and try again.',
  );
  await expect(page.getByRole('link', { name: /Download image .*\.png/ })).toHaveCount(0);

  // Dropped as UI-unreachable (no live assertion):
  // - the shared 'sequence' refusal can only trigger when sequence bytes (avis/acTL brands) are
  //   misnamed .dng; the input stage accepts only .dng names/DNG mime types, and the message text
  //   refers to still PNG/AVIF/HEIC images, not to DNG input, so no DNG path reaches it.
  // - running with no file selected cannot be triggered from the tool stage: the run button sits
  //   inside the workspace, which stays hidden until a file is chosen, so the workflow's
  //   minimum-files guard is UI-unreachable here (the landing quotes only reachable refusals).
  await page.goto('/app/dng-to-png/');
  await expect(runButton(page)).toBeHidden();
});

test('dng-to-png landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/dng-to-png/');
    await expectPublicGuide(page);
    await expect(page.locator('.dp-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for dng-to-png stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/dng-to-png/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dp-steps')).toHaveCount(0);
});
