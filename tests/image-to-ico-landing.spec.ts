import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Fixtures hand-rolled by .scratch/image-to-ico-probe/probe.mjs (zlib + CRC32 PNGs):
//   probe-64.png     64x64 opaque solid rgb(34, 81, 255)
//   small-16.png     16x16 solid rgb(255, 90, 40) at alpha 128
//   big-300.png      300x300 opaque solid rgb(20, 160, 90)
//   wide-120x60.png  120x60 opaque solid rgb(140, 60, 200)
// The processor (src/tools/suite/images-extras.ts:491-510) draws the decoded bitmap
// contain-and-centred onto 16/32/48/256 square canvases (scale = min(w,h) ratio, so a
// source smaller than an entry is enlarged into it and a non-square source keeps its
// shape on transparent bands), encodes each canvas as a PNG and packs them with
// buildIco (lines 129-154): header reserved 0 / type 1 / count 4, per entry width and
// height bytes (0 for 256), colour count 0, reserved 0, planes 1, bit count 32,
// cumulative offsets from byte 70. Browser PNG bytes differ from the probe's, so the
// live replay parses structure and recomputes offsets from the downloaded header
// instead of pinning probe byte counts; solid fixtures keep centre pixels (and, for
// the wide case, the transparent corner) engine-independent.
const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/examples/image-to-ico/${name}`, import.meta.url));
const probe64Png = fixture('probe-64.png');
const small16Png = fixture('small-16.png');
const big300Png = fixture('big-300.png');
const widePng = fixture('wide-120x60.png');
const casesPath = fixture('cases.json');

const SIZES = [16, 32, 48, 256] as const;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads/i,
  /entirely on your device/i,
  /100% local/i,
];

type IcoEntry = {
  index: number;
  widthByte: number;
  heightByte: number;
  declaredSize: number;
  colorCount: number;
  reservedByte: number;
  planes: number;
  bitCount: number;
  bytesInRes: number;
  offset: number;
  payload: Buffer;
};

function parseIco(buf: Buffer): IcoEntry[] {
  expect([...buf.subarray(0, 4)]).toEqual([0, 0, 1, 0]); // reserved 0, type 1 (icon)
  expect(buf.readUInt16LE(0)).toBe(0);
  expect(buf.readUInt16LE(2)).toBe(1);
  const count = buf.readUInt16LE(4);
  expect(count).toBe(4);
  const entries: IcoEntry[] = [];
  for (let i = 0; i < count; i += 1) {
    const base = 6 + i * 16;
    const widthByte = buf[base]!;
    const heightByte = buf[base + 1]!;
    const bytesInRes = buf.readUInt32LE(base + 8);
    const offset = buf.readUInt32LE(base + 12);
    entries.push({
      index: i,
      widthByte,
      heightByte,
      declaredSize: widthByte === 0 ? 256 : widthByte,
      colorCount: buf[base + 2]!,
      reservedByte: buf[base + 3]!,
      planes: buf.readUInt16LE(base + 4),
      bitCount: buf.readUInt16LE(base + 6),
      bytesInRes,
      offset,
      payload: buf.subarray(offset, offset + bytesInRes),
    });
  }
  expect(entries.map((e) => e.widthByte)).toEqual([16, 32, 48, 0]);
  expect(entries.map((e) => e.heightByte)).toEqual([16, 32, 48, 0]);
  expect(entries.map((e) => e.declaredSize)).toEqual([...SIZES]);
  for (const entry of entries) {
    expect(entry.colorCount).toBe(0);
    expect(entry.reservedByte).toBe(0);
    expect(entry.planes).toBe(1);
    expect(entry.bitCount).toBe(32);
    expect(entry.bytesInRes).toBe(entry.payload.length);
    expect([...entry.payload.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
  }
  expect(entries[0]!.offset).toBe(70); // 6-byte header + 4 x 16-byte entries
  for (let i = 1; i < entries.length; i += 1) {
    expect(entries[i]!.offset).toBe(entries[i - 1]!.offset + entries[i - 1]!.bytesInRes);
  }
  const last = entries[entries.length - 1]!;
  expect(last.offset + last.bytesInRes).toBe(buf.length);
  return entries;
}

async function pixel(buffer: Buffer, x: number, y: number) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const offset = (y * info.width + x) * info.channels;
  return [...data.subarray(offset, offset + 4)];
}

function expectNear(actual: number[], expected: number[], tolerance: number) {
  expect(actual).toHaveLength(4);
  for (let i = 0; i < 4; i += 1) {
    expect(Math.abs(actual[i]! - expected[i]!), `channel ${i}: got ${actual[i]}, want ~${expected[i]}`).toBeLessThanOrEqual(tolerance);
  }
}

async function runToIco(page: Page, path: string, sourceName: string, icoName: string) {
  await page.goto('/image-tools/image-to-ico/');
  await page.locator('input[type=file]').setInputFiles(path);
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toContainText(
    `Built multi-size .ico (16, 32, 48, 256) from ${sourceName}.`,
    { timeout: 60000 },
  );
  const link = page.getByRole('link', { name: `Download ${icoName}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(icoName);
  return readFile((await download.path())!);
}

test('image-to-ico landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/image-to-ico/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/image-to-ico\/$/);
  await expect(page.getByRole('heading', { name: 'Image to ICO', level: 1 })).toBeVisible();

  for (const id of ['convert-steps', 'entry-table', 'small-and-wide-sources', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // No trust phrases, and no download affordance in the guide or output stage yet.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const stackText = (await page.locator('.tool-marketing-stack').textContent()) ?? '';
  for (const phrase of BANNED) expect(stackText).not.toMatch(phrase);
  await expect(page.locator('[data-wb-output] a')).toHaveCount(0);

  // Fixtures and the probe record match the entry table quoted in the guide.
  const cases = JSON.parse(await readFile(casesPath, 'utf8')) as {
    filenameCases: { input: string; output: string }[];
    cases: {
      input: string;
      width: number;
      height: number;
      fixtureBytes: number;
      drawPlan: { size: number; direction: string; scale: number; drawnWidth: number; drawnHeight: number; dx: number; dy: number }[];
      probeEntries: { entrySize: number; widthByte: number; heightByte: number; declaredSize: number; probeOffset: number; isPngPayload: boolean; payloadIhdrWidth: number; payloadIhdrHeight: number }[];
    }[];
  };
  const byInput = (name: string) => cases.cases.find((c) => c.input === name)!;
  const probe64 = byInput('probe-64.png');
  expect(probe64).toMatchObject({ width: 64, height: 64, fixtureBytes: 208 });
  expect(probe64.probeEntries.map((e) => [e.entrySize, e.widthByte, e.heightByte])).toEqual([
    [16, 16, 16],
    [32, 32, 32],
    [48, 48, 48],
    [256, 0, 0],
  ]);
  expect(probe64.probeEntries[0]!.probeOffset).toBe(70);
  for (const entry of probe64.probeEntries) {
    expect(entry.isPngPayload).toBe(true);
    expect([entry.payloadIhdrWidth, entry.payloadIhdrHeight]).toEqual([entry.entrySize, entry.entrySize]);
  }
  // The 64px source downscales to 16/32/48 and enlarges x4 into the 256 entry.
  expect(probe64.drawPlan.map((p) => p.direction)).toEqual(['downscale', 'downscale', 'downscale', 'upscale']);
  expect(probe64.drawPlan[3]!.scale).toBe(4);
  // Small source: still four entries, 256 drawn at scale 16.
  const small = byInput('small-16.png');
  expect(small.probeEntries).toHaveLength(4);
  expect(small.drawPlan.map((p) => p.scale)).toEqual([1, 2, 3, 16]);
  // Wide source: contain fit, centred with transparent bands.
  const wide = byInput('wide-120x60.png');
  expect(wide.drawPlan.map((p) => [p.drawnWidth, p.drawnHeight, p.dy])).toEqual([
    [16, 8, 4],
    [32, 16, 8],
    [48, 24, 12],
    [256, 128, 64],
  ]);
  expect(cases.filenameCases.find((c) => c.input === 'archive.tar.png')?.output).toBe('archive.tar.ico');
  expect(cases.filenameCases.find((c) => c.input === '.png')?.output).toBe('image.ico');

  for (const [path, width, height] of [
    [probe64Png, 64, 64],
    [small16Png, 16, 16],
    [big300Png, 300, 300],
    [widePng, 120, 60],
  ] as const) {
    const bytes = await readFile(path);
    expect([...bytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
    await expect(sharp(bytes).metadata()).resolves.toMatchObject({ format: 'png', width, height });
  }

  // Steps quote the real controls: one file field, the fixed run action, the output
  // name and the processor's result line.
  const steps = page.locator('section[aria-labelledby="convert-steps"]');
  await expect(steps).toContainText('Choose image');
  await expect(steps).toContainText('.tga');
  await expect(steps).toContainText('Image to ICO');
  await expect(steps).toContainText('probe-64.ico');
  await expect(steps).toContainText('Built multi-size .ico (16, 32, 48, 256) from probe-64.png.');
  await expect(steps).toContainText('not a PNG with its extension changed');

  // Entry table: sizes, the 0-means-256 byte, header bytes and the byte-70 start.
  const tableSection = page.locator('section[aria-labelledby="entry-table"]');
  const rows = tableSection.locator('tbody tr');
  await expect(rows).toHaveCount(4);
  await expect(tableSection).toContainText('00 00 01 00');
  await expect(tableSection).toContainText('byte 70');
  await expect(tableSection).toContainText('0 means 256');
  await expect(tableSection).toContainText('Complete PNG, 256 × 256 px');
  await expect(tableSection).toContainText('no BMP-style (DIB) entries');
  await expect(tableSection).toContainText('colour count 0');
  await expect(tableSection).toContainText('planes 1 and bit count 32');

  // Small-source and non-square rules, alpha behaviour and companion-tool links.
  const fit = page.locator('section[aria-labelledby="small-and-wide-sources"]');
  await expect(fit).toContainText('still written, enlarged');
  await expect(fit).toContainText('scale 16');
  await expect(fit).toContainText('adds no detail');
  await expect(fit).toContainText('256 × 128 at offset 64');
  await expect(fit).toContainText('transparent bands above and below');
  await expect(fit).toContainText('half-transparent pixels stay half-transparent');
  await expect(fit.locator('a[href="/image-tools/crop-image/"]')).toBeVisible();
  await expect(fit.locator('a[href="/image-tools/ico-to-png/"]')).toBeVisible();

  // Limits live in a closed disclosure until opened, with the verbatim messages.
  const limits = page.locator('section[aria-labelledby="if-it-fails"]');
  const details = limits.locator('details.i2i-technical');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').click();
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('archive.tar.ico');
  await expect(details).toContainText('image.ico');
  await expect(details).toContainText('40-megapixel canvas cap');
  await expect(details).toContainText('does not iterate animation frames');
  await expect(details).toContainText('Choose an image to convert to .ico first.');
  await expect(details).toContainText('Canvas 2D context is unavailable.');
  await expect(details).toContainText('Could not encode image.');

  // Visible FAQs and structured data align 1:1 when the tool ships FAQs; otherwise neither is present.
  const faqCount = await page.locator('.faq-item').count();
  const scriptCount = await page.locator('script[type="application/ld+json"]').count();
  if (scriptCount > 0) {
    const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
    const graph = jsonLd['@graph'] ?? [jsonLd];
    const faqNode = graph.find((node: { '@type': string }) => node['@type'] === 'FAQPage');
    if (faqCount > 0) {
      expect(faqNode).toBeTruthy();
      expect(faqNode.mainEntity).toHaveLength(faqCount);
      expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
        await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
      );
      expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
        await page.locator('.faq-answer p').allTextContents(),
      );
    } else {
      expect(faqNode).toBeUndefined();
    }
  }

  expect(uploads).toEqual([]);
});

test('image-to-ico live replay: probe-64 parses as a 4-entry ICO of PNG payloads at advancing offsets', async ({ page }) => {
  test.setTimeout(120_000);

  const ico = await runToIco(page, probe64Png, 'probe-64.png', 'probe-64.ico');
  const entries = parseIco(ico);
  for (const entry of entries) {
    await expect(sharp(entry.payload).metadata()).resolves.toMatchObject({
      format: 'png',
      width: entry.declaredSize,
      height: entry.declaredSize,
    });
    const centre = Math.floor(entry.declaredSize / 2);
    expectNear(await pixel(entry.payload, centre, centre), [34, 81, 255, 255], 12);
  }
});

test('image-to-ico small, wide and oversized sources: enlarged entries, centred fit on transparency, downscaled entries', async ({ page }) => {
  test.setTimeout(180_000);

  // 16x16 half-transparent source: all four entries are still written (256 at scale 16).
  const smallIco = await runToIco(page, small16Png, 'small-16.png', 'small-16.ico');
  const smallEntries = parseIco(smallIco);
  await expect(sharp(smallEntries[3]!.payload).metadata()).resolves.toMatchObject({ format: 'png', width: 256, height: 256 });
  for (const entry of [smallEntries[0]!, smallEntries[3]!]) {
    const centre = Math.floor(entry.declaredSize / 2);
    const px = await pixel(entry.payload, centre, centre);
    expect(px[3]!, 'alpha stays half-transparent').toBeGreaterThanOrEqual(112);
    expect(px[3]!).toBeLessThanOrEqual(144);
    expect(px[0]!).toBeGreaterThan(180);
    expect(px[1]!).toBeGreaterThanOrEqual(50);
    expect(px[1]!).toBeLessThanOrEqual(130);
    expect(px[2]!).toBeLessThan(110);
  }

  // 120x60 source: picture kept whole and centred; corners stay transparent.
  const wideIco = await runToIco(page, widePng, 'wide-120x60.png', 'wide-120x60.ico');
  const wideEntries = parseIco(wideIco);
  const wide16 = wideEntries[0]!.payload;
  expect((await pixel(wide16, 0, 0))[3]).toBe(0); // transparent band above the drawing
  expectNear(await pixel(wide16, 8, 8), [140, 60, 200, 255], 12);
  const wide256 = wideEntries[3]!.payload;
  expect((await pixel(wide256, 0, 0))[3]).toBe(0);
  expectNear(await pixel(wide256, 128, 128), [140, 60, 200, 255], 12);

  // 300x300 source: every entry is a downscale of the source.
  const bigIco = await runToIco(page, big300Png, 'big-300.png', 'big-300.ico');
  const bigEntries = parseIco(bigIco);
  for (const entry of bigEntries) {
    await expect(sharp(entry.payload).metadata()).resolves.toMatchObject({
      format: 'png',
      width: entry.declaredSize,
      height: entry.declaredSize,
    });
    const centre = Math.floor(entry.declaredSize / 2);
    expectNear(await pixel(entry.payload, centre, centre), [20, 160, 90, 255], 12);
  }
});

test('image-to-ico refuses an undecodable file and a run with no file, with no download', async ({ page }) => {
  test.setTimeout(90_000);

  await page.goto('/image-tools/image-to-ico/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60000 });
  expect(((await page.locator('[data-wb-error]').textContent()) ?? '').trim().length).toBeGreaterThan(0);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/image-to-ico/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image to convert to .ico first.', { timeout: 60000 });
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('image-to-ico landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/image-to-ico/');
    await expectPublicGuide(page);
    await expect(page.locator('.i2i-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for image-to-ico stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/image-to-ico/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.i2i-section')).toHaveCount(0);
});
