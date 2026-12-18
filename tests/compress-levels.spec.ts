import { inflateSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { degrees, PDFBool, PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import sharp from 'sharp';

async function pickPdf(page: Page, bytes: Uint8Array, name = 'input.pdf') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function downloadPdf(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  return readFile((await (await download).path())!);
}

async function textPdf(compact = true) {
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]).drawText('Original PDF text', { x: 45, y: 430, size: 22 });
  pdf.addPage([400, 500]).drawText('Second page words', { x: 45, y: 430, size: 22 });
  return pdf.save({ useObjectStreams: compact });
}

/** Photo-like two-page fixture: large JPEG page images, no embedded text. */
async function scanPdf() {
  const pages: Buffer[] = [];
  for (let index = 0; index < 2; index += 1) {
    const raw = randomBytes(1200 * 1500 * 3);
    const photo = await sharp(raw, { raw: { width: 1200, height: 1500, channels: 3 } })
      .blur(6)
      .jpeg({ quality: 95 })
      .toBuffer();
    pages.push(photo);
  }
  const pdf = await PDFDocument.create();
  for (const photo of pages) {
    const image = await pdf.embedJpg(photo);
    pdf.addPage([600, 750]).drawImage(image, { x: 0, y: 0, width: 600, height: 750 });
  }
  return pdf.save();
}

async function readText(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const document = await task.promise;
    const sizes: { width: number; height: number }[] = [];
    const texts: string[] = [];
    for (let index = 1; index <= document.numPages; index += 1) {
      const sheet = await document.getPage(index);
      const viewport = sheet.getViewport({ scale: 1 });
      sizes.push({ width: viewport.width, height: viewport.height });
      const content = await sheet.getTextContent();
      texts.push(content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' '));
    }
    return { pages: document.numPages, sizes, texts };
  } finally {
    await task.destroy();
  }
}

function trackPrivateRequests(page: Page) {
  const seen: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) {
      seen.push(`${request.method()} ${request.url()}`);
    }
  });
  return seen;
}

async function runLevel(page: Page, input: Uint8Array, level: 'Basic' | 'Moderate' | 'Strong') {
  await page.goto('/app/compress-pdf/');
  await pickPdf(page, input);
  await page.getByRole('radio', { name: level, exact: true }).check();
  await expect(page.locator('[data-estimate-delta]')).toHaveText(/^-\d+%$/, { timeout: 30000 });
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  return downloadPdf(page);
}

function embeddedImages(pdf: PDFDocument) {
  return pdf.context.enumerateIndirectObjects().map(([, obj]) => obj)
    .filter((obj): obj is PDFRawStream => obj instanceof PDFRawStream && obj.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image'));
}

test('Basic reuses identical banners without changing their bytes or text', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const banner = await sharp(randomBytes(600 * 120 * 3), { raw: { width: 600, height: 120, channels: 3 } }).jpeg().toBuffer();
  for (let n = 0; n < 10; n++) {
    const sheet = pdf.addPage([600, 750]);
    sheet.drawImage(await pdf.embedJpg(banner), { x: 25, y: 600, width: 550, height: 110 });
    sheet.drawText('Page ' + (n + 1), { x: 25, y: 500 });
  }
  const input = await pdf.save();
  const output = await runLevel(page, input, 'Basic');
  expect(output.length).toBeLessThan(input.length / 5);
  const saved = await PDFDocument.load(output);
  const images = embeddedImages(saved);
  expect(images).toHaveLength(1);
  expect(banner.equals(images[0].getContents())).toBe(true);
  for (const sheet of saved.getPages()) {
    const resources = sheet.node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
    expect(resources.lookup(resources.keys()[0])).toBe(images[0]);
  }
  expect((await readText(output)).texts).toEqual(Array.from({ length: 10 }, (_, i) => 'Page ' + (i + 1)));
});

test('Basic reuses identical images inside Form XObjects with inline Resources', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const ctx = pdf.context;
  const banner = await sharp(randomBytes(600 * 120 * 3), { raw: { width: 600, height: 120, channels: 3 } }).jpeg().toBuffer();
  const sheet = pdf.addPage([600, 750]);
  for (let i = 0; i < 4; i++) {
    const image = await pdf.embedJpg(banner);
    await image.embed();
    const form = ctx.register(ctx.stream('q 300 0 0 60 0 0 cm /Logo Do Q', {
      Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 300, 60],
      Resources: { XObject: { Logo: image.ref } },
    }));
    sheet.node.setXObject(PDFName.of(`Form${i}`), form);
    sheet.node.addContentStream(ctx.register(ctx.stream(`q 1 0 0 1 20 ${100 + i * 120} cm /Form${i} Do Q`)));
  }
  const input = await pdf.save();
  const output = await runLevel(page, input, 'Basic');
  expect(output.length).toBeLessThan(input.length / 2);
  const saved = await PDFDocument.load(output);
  expect(embeddedImages(saved)).toHaveLength(1);
});

test('Moderate and Strong compress ICCBased JPEGs and PNG-predicted Flate images', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const ctx = pdf.context;
  const sheet = pdf.addPage([600, 750]);

  // 1. High-quality JPEG using [/ICCBased ref] (/N 3), standard in macOS/Word/Chrome PDFs.
  const jpeg = await sharp(randomBytes(900 * 600 * 3), { raw: { width: 900, height: 600, channels: 3 } })
    .blur(4).jpeg({ quality: 95 }).toBuffer();
  const iccProfile = ctx.register(ctx.flateStream(new Uint8Array(64), { N: 3 }));
  const iccImage = ctx.register(ctx.stream(jpeg, {
    Type: 'XObject', Subtype: 'Image', Width: 900, Height: 600,
    ColorSpace: [PDFName.of('ICCBased'), iccProfile], BitsPerComponent: 8,
    Filter: 'DCTDecode', Decode: [0, 1, 0, 1, 0, 1], DecodeParms: { ColorTransform: 1 },
  }));
  sheet.node.setXObject(PDFName.of('Photo'), iccImage);
  sheet.node.addContentStream(ctx.register(ctx.stream('q 360 0 0 240 20 450 cm /Photo Do Q')));

  // 2. Flate RGB image using PNG Up predictor (Predictor 12).
  const w = 320;
  const h = 200;
  const raw = randomBytes(w * h * 3);
  const predicted = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    predicted[y * (w * 3 + 1)] = 2; // PNG Up filter
    for (let x = 0; x < w * 3; x++) {
      const cur = raw[y * w * 3 + x];
      const up = y > 0 ? raw[(y - 1) * w * 3 + x] : 0;
      predicted[y * (w * 3 + 1) + 1 + x] = (cur - up) & 0xff;
    }
  }
  const flateImage = ctx.register(ctx.flateStream(predicted, {
    Type: 'XObject', Subtype: 'Image', Width: w, Height: h,
    ColorSpace: 'DeviceRGB', BitsPerComponent: 8,
    DecodeParms: { Predictor: 12, Colors: 3, BitsPerComponent: 8, Columns: w },
  }));
  sheet.node.setXObject(PDFName.of('PngPred'), flateImage);
  sheet.node.addContentStream(ctx.register(ctx.stream('q 320 0 0 200 20 120 cm /PngPred Do Q')));

  const input = await pdf.save();
  const moderate = await runLevel(page, input, 'Moderate');
  const strong = await runLevel(page, input, 'Strong');
  expect(moderate.length).toBeLessThan(input.length * 0.5);
  expect(strong.length).toBeLessThan(moderate.length);
  for (const output of [moderate, strong]) {
    const images = embeddedImages(await PDFDocument.load(output));
    expect(images).toHaveLength(2);
    for (const image of images) {
      expect(image.dict.lookup(PDFName.of('Filter'))).toBe(PDFName.of('DCTDecode'));
      expect(image.dict.has(PDFName.of('DecodeParms'))).toBe(false);
    }
  }
});

test('Strong packs a black-and-white DeviceRGB scan to 1-bit DeviceGray', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const sheet = pdf.addPage();
  const width = 403;
  const height = 201;
  const gray = randomBytes(width * height);
  const rgb = Buffer.alloc(width * height * 3);
  for (let i = 0; i < gray.length; i++) {
    const v = gray[i] > 127 ? 255 : 0;
    gray[i] = v;
    rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = v;
  }
  const scan = pdf.context.flateStream(rgb, {
    Type: 'XObject', Subtype: 'Image', Width: width, Height: height, ColorSpace: 'DeviceRGB', BitsPerComponent: 8,
  });
  sheet.node.setXObject(PDFName.of('Scan'), pdf.context.register(scan));
  sheet.node.addContentStream(pdf.context.register(pdf.context.stream('q 320 0 0 160 0 0 cm /Scan Do Q')));
  const input = await pdf.save();
  const output = await runLevel(page, input, 'Strong');
  expect(output.length).toBeLessThan(input.length * 0.7);
  const [image] = embeddedImages(await PDFDocument.load(output));
  expect(image.dict.lookup(PDFName.of('ColorSpace'))).toBe(PDFName.of('DeviceGray'));
  expect(image.dict.lookup(PDFName.of('BitsPerComponent'))?.toString()).toBe('1');
  const packed = inflateSync(image.getContents());
  const stride = Math.ceil(width / 8);
  expect(packed.length).toBe(stride * height);
  const unpacked = Buffer.alloc(gray.length);
  for (let i = 0; i < unpacked.length; i++) {
    const x = i % width;
    const byte = packed[Math.floor(i / width) * stride + Math.floor(x / 8)];
    unpacked[i] = byte & (128 >> (x % 8)) ? 255 : 0;
  }
  expect(unpacked.equals(gray)).toBe(true);
});

test('Moderate and Strong explain when they match Basic on a text-only PDF', async ({ page }) => {
  await page.goto('/app/compress-pdf/');
  await pickPdf(page, await textPdf(false));
  const label = page.locator('[data-estimate-label]');
  await expect(label).toHaveText('Estimated size', { timeout: 30_000 });
  await page.getByRole('radio', { name: 'Moderate', exact: true }).check();
  await expect(label).toHaveText(/Same as Basic/, { timeout: 30_000 });
  await page.getByRole('radio', { name: 'Strong', exact: true }).check();
  await expect(label).toHaveText(/Same as Basic/, { timeout: 30_000 });
});

test('Basic keeps distinct image settings even when the JPEG bytes match', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const banner = await sharp(randomBytes(400 * 200 * 3), { raw: { width: 400, height: 200, channels: 3 } }).jpeg().toBuffer();
  const sheet = pdf.addPage();
  for (let i = 0; i < 3; i++) {
    const image = await pdf.embedJpg(banner);
    sheet.drawImage(image, { x: 20, y: 200 * i, width: 300, height: 150 });
    await image.embed();
    if (i === 2) (pdf.context.lookup(image.ref) as PDFRawStream).dict.set(PDFName.of('Interpolate'), PDFBool.True);
  }
  const saved = await PDFDocument.load(await runLevel(page, await pdf.save(), 'Basic'));
  const images = embeddedImages(saved);
  expect(images).toHaveLength(2);
  expect(images.filter(image => image.dict.has(PDFName.of('Interpolate')))).toHaveLength(1);
});

test('Basic shares duplicate font programs while keeping separate descriptors', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const font = await readFile('node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf');
  const ctx = pdf.context;
  for (let i = 0; i < 2; i++) {
    const sheet = pdf.addPage();
    const program = ctx.register(ctx.flateStream(font, { Length1: font.length }));
    const descriptor = ctx.register(ctx.obj({
      Type: 'FontDescriptor', FontName: 'LiberationSans', Flags: 32, FontBBox: [-544, -303, 1301, 980],
      ItalicAngle: 0, Ascent: 905, Descent: -212, CapHeight: 688, StemV: 80, FontFile2: program,
    }));
    const face = ctx.register(ctx.obj({
      Type: 'Font', Subtype: 'TrueType', BaseFont: 'LiberationSans', Encoding: 'WinAnsiEncoding',
      FontDescriptor: descriptor, FirstChar: 65, LastChar: 65, Widths: [667],
    }));
    sheet.node.setFontDictionary(PDFName.of('Body'), face);
    sheet.node.addContentStream(ctx.register(ctx.stream('BT /Body 16 Tf 40 100 Td (A) Tj ET')));
  }
  const input = await pdf.save();
  const output = await runLevel(page, input, 'Basic');
  expect(output.length).toBeLessThan(input.length * 0.6);
  const saved = await PDFDocument.load(output);
  const descriptors = saved.getPages().map(sheet => sheet.node.Resources()!.lookup(PDFName.of('Font'), PDFDict)
    .lookup(PDFName.of('Body'), PDFDict).lookup(PDFName.of('FontDescriptor'), PDFDict));
  expect(descriptors[0]).not.toBe(descriptors[1]);
  expect(descriptors[0].lookup(PDFName.of('FontFile2'))).toBeInstanceOf(PDFRawStream);
  expect(descriptors[1].lookup(PDFName.of('FontFile2'))).toBe(descriptors[0].lookup(PDFName.of('FontFile2')));
  expect((await readText(output)).texts).toEqual(['A', 'A']);
});

test('image resizing uses the largest placement, including rotated uses on later pages', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const photo = await sharp(randomBytes(1400 * 700 * 3), { raw: { width: 1400, height: 700, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
  const first = pdf.addPage([600, 750]);
  const second = pdf.addPage([600, 750]);
  first.drawImage(await pdf.embedJpg(photo), { x: 10, y: 20, width: 72, height: 36 });
  second.drawImage(await pdf.embedJpg(photo), { x: 300, y: 20, width: 288, height: 144, rotate: degrees(90) });
  const input = await pdf.save();
  for (const [level, width] of [['Moderate', 600], ['Strong', 400]] as const) {
    const output = await runLevel(page, input, level);
    const images = embeddedImages(await PDFDocument.load(output));
    expect(images).toHaveLength(1);
    const photo = await sharp(images[0].getContents()).metadata();
    expect([photo.width, photo.height]).toEqual([width, width / 2]);
  }
});

test('Strong keeps every pixel of a black-and-white scan with padded rows', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const sheet = pdf.addPage();
  const width = 803;
  const height = 401;
  const pixels = randomBytes(width * height);
  for (let i = 0; i < pixels.length; i++) pixels[i] = pixels[i] > 127 ? 255 : 0;
  const scan = pdf.context.flateStream(pixels, {
    Type: 'XObject', Subtype: 'Image', Width: width, Height: height, ColorSpace: 'DeviceGray', BitsPerComponent: 8,
  });
  sheet.node.setXObject(PDFName.of('Scan'), pdf.context.register(scan));
  sheet.node.addContentStream(pdf.context.register(pdf.context.stream('q 320 0 0 160 0 0 cm /Scan Do Q')));
  const input = await pdf.save();
  const output = await runLevel(page, input, 'Strong');
  expect(output.length).toBeLessThan(input.length);
  const [image] = embeddedImages(await PDFDocument.load(output));
  expect(image.dict.lookup(PDFName.of('BitsPerComponent'))?.toString()).toBe('1');
  const packed = inflateSync(image.getContents());
  const stride = Math.ceil(width / 8);
  expect(packed.length).toBe(stride * height);
  const unpacked = Buffer.alloc(pixels.length);
  for (let i = 0; i < unpacked.length; i++) {
    const x = i % width;
    const byte = packed[Math.floor(i / width) * stride + Math.floor(x / 8)];
    unpacked[i] = byte & (128 >> (x % 8)) ? 255 : 0;
  }
  expect(unpacked.equals(pixels)).toBe(true);
});

test('compress offers Basic, Moderate, and Strong with per-level consequences', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, await textPdf());
  const group = page.getByRole('radiogroup', { name: /strength/i });
  await expect(group).toBeVisible();
  const basic = group.getByRole('radio', { name: 'Basic', exact: true });
  const moderate = group.getByRole('radio', { name: 'Moderate', exact: true });
  const strong = group.getByRole('radio', { name: 'Strong', exact: true });
  await expect(basic).toBeChecked();
  await expect(group.getByText(/images sharp/)).toBeVisible();
  await expect(group.getByText(/Reduces image detail/)).toBeHidden();
  await moderate.check();
  await expect(group.getByText(/Shrinks photos/)).toBeVisible();
  await expect(group.getByText(/images sharp/)).toBeHidden();
  await strong.check();
  await expect(strong).toHaveAccessibleDescription(/Reduces image detail.*Keeps text selectable/);
  await expect(group.getByText(/Reduces image detail/)).toBeVisible();
  await expect(group.getByText(/Shrinks photos/)).toBeHidden();
});

test('compact text PDFs stay byte-identical across levels and never show a size increase', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  const input = await textPdf();
  await pickPdf(page, input);
  // Mobile stacks both async previews above the button. Wait for their layout.
  await expect(page.locator('[data-generic-preview] .preview-page canvas')).toHaveCount(2);
  const estimate = page.locator('[data-compress-estimate]');
  for (const level of ['Basic', 'Moderate', 'Strong']) {
    await page.getByRole('radio', { name: level }).check();
    await expect(estimate).toContainText('Already optimized', { timeout: 30_000 });
    await expect(estimate.locator('[data-estimate-delta]')).toHaveText('0%');
    await expect(estimate.locator('[data-estimate-bar]')).toBeHidden();
    await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
    await expect(page.locator('[data-pdf-ready]')).toContainText('Already optimized');
    await expect(page.locator('[data-compress-download-split] a[download]')).toHaveAttribute('download', 'input.pdf');
    expect((await downloadPdf(page)).equals(Buffer.from(input))).toBe(true);
  }
});

test('image compression preserves digital text and form fields alongside a shared RGB image', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const raw = randomBytes(900 * 750 * 3);
  const png = await sharp(raw, { raw: { width: 900, height: 750, channels: 3 } }).png().toBuffer();
  const photo = await pdf.embedPng(png);
  for (let i = 0; i < 2; i++) {
    const sheet = pdf.addPage([500, 640]);
    sheet.drawText('Searchable heading', { x: 30, y: 590 });
    sheet.drawImage(photo, { x: 30, y: 150, width: 420, height: 350 });
  }
  // A transparent image needs both its colour stream and the separate opacity mask.
  const rgba = await sharp(randomBytes(120 * 120 * 4), { raw: { width: 120, height: 120, channels: 4 } }).png().toBuffer();
  pdf.getPage(0).drawImage(await pdf.embedPng(rgba), { x: 240, y: 30, width: 60, height: 60 });
  const field = pdf.getForm().createTextField('project');
  field.setText('Atlas');
  field.addToPage(pdf.getPage(0), { x: 30, y: 40, width: 100, height: 30 });
  const input = await pdf.save();
  await page.goto('/app/compress-pdf/');
  await pickPdf(page, input);
  for (const level of ['Moderate', 'Strong']) {
    await page.getByRole('radio', { name: level }).check();
    const delta = page.locator('[data-estimate-delta]');
    await expect(delta).toHaveText(/^-\d+%$/, { timeout: 30000 });
    const estimate = await delta.innerText();
    await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
    const output = await downloadPdf(page);
    expect(output.length).toBeLessThan(input.length / 2);
    expect(estimate).toBe(Math.round(100 * (output.length - input.length) / input.length) + '%');
    expect((await readText(output)).texts).toEqual(['Searchable heading', 'Searchable heading']);
    const saved = await PDFDocument.load(output);
    expect(saved.getForm().getTextField('project').getText()).toBe('Atlas');
    const images = embeddedImages(saved);
    expect(images.filter(image => image.dict.lookup(PDFName.of('Filter')) === PDFName.of('DCTDecode'))).toHaveLength(1);
    const transparent = images.find(image => image.dict.has(PDFName.of('SMask')))!;
    const mask = transparent.dict.lookup(PDFName.of('SMask'));
    if (!(mask instanceof PDFRawStream)) throw new Error('Missing image opacity mask');
    for (const image of [transparent, mask]) {
      expect(image.dict.lookup(PDFName.of('Filter'))).toBe(PDFName.of('FlateDecode'));
    }
  }
});

test('Basic keeps selectable text and reports a measured delta', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  const privateRequests = trackPrivateRequests(page);
  await pickPdf(page, await textPdf(false));
  await page.getByRole('radio', { name: /Basic/ }).check();
  await expect(page.locator('[data-estimate-delta]')).toHaveText(/^-?\d+%$/, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  await expect(page.locator('[data-compress-estimate]')).toBeHidden();
  const summary = page.locator('[data-compress-done]');
  await expect(summary).toContainText(/Compressed.*\([+-]?\d+%\)/);
  await expect(summary.getByText(/\bNaN\b/)).toHaveCount(0);
  const output = await downloadPdf(page);
  expect((await downloadPdf(page)).length).toBeGreaterThan(0);
  const parsed = await readText(output);
  expect(parsed.pages).toBe(2);
  expect(parsed.sizes).toEqual([
    { width: 400, height: 500 },
    { width: 400, height: 500 },
  ]);
  expect(parsed.texts.join(' ')).toContain('Original PDF text');
  expect(privateRequests).toEqual([]);
});

test('Moderate and Strong shrink a scan below Basic, Strong smallest', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/pdf-tools/compress-pdf/');
  const input = await scanPdf();
  expect(input.length).toBeGreaterThan(100_000);

  await pickPdf(page, input, 'scan.pdf');
  await expect(page.locator('[data-estimate-delta]')).toHaveText(/^-?\d+%$/, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  const basic = await downloadPdf(page);
  const basicParsed = await readText(basic);
  expect(basicParsed.pages).toBe(2);

  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, input, 'scan.pdf');
  await page.getByRole('radio', { name: /Moderate/ }).check();
  await expect(page.locator('[data-estimate-delta]')).toHaveText(/^-?\d+%$/, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  const moderate = await downloadPdf(page);
  const moderateParsed = await readText(moderate);
  expect(moderateParsed.pages).toBe(2);
  expect(moderateParsed.sizes).toEqual([
    { width: 600, height: 750 },
    { width: 600, height: 750 },
  ]);
  expect(moderateParsed.texts.join('')).toBe('');
  expect(moderate.length).toBeLessThan(basic.length);

  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, input, 'scan.pdf');
  await page.getByRole('radio', { name: /Strong/ }).check();
  await expect(page.locator('[data-estimate-delta]')).toHaveText(/^-?\d+%$/, { timeout: 30_000 });
  await expect(page.locator('[data-estimate-delta]')).toHaveText(/^-\d+%$/);
  const bar = page.locator('[data-estimate-bar]');
  await expect(bar).toBeVisible();
  const ratio = await bar.evaluate((el) => el.clientWidth / el.parentElement!.clientWidth);
  expect(ratio).toBeGreaterThan(0);
  expect(ratio).toBeLessThan(1);
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  const strong = await downloadPdf(page);
  const strongParsed = await readText(strong);
  expect(strongParsed.pages).toBe(2);
  expect(strongParsed.sizes).toEqual([
    { width: 600, height: 750 },
    { width: 600, height: 750 },
  ]);
  expect(strongParsed.texts.join('')).toBe('');
  expect(strong.length).toBeLessThanOrEqual(moderate.length);
});

test('compress keeps the same stem filename and level-agnostic download name', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, await textPdf(false), 'report.pdf');
  await page.getByRole('radio', { name: /Strong/ }).check();
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  expect((await download).suggestedFilename()).toBe('report-compressed.pdf');
});

test('compress rejects invalid, encrypted, and oversize inputs before running', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('not a pdf'),
  });
  await expect(page.getByText(/is not a supported file type/)).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  await page.goto('/app/compress-pdf/');
  await pickPdf(page, Buffer.from(new Uint8Array(11 * 1024 * 1024)), 'big.pdf');
  await expect(page.locator('[data-group-error]')).toContainText(/exceeds/);
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
});

test('compress rejects an encrypted PDF with the existing message', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/pdf-tools/protect-pdf/');
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]).drawText('Secret words', { x: 45, y: 430, size: 22 });
  await pickPdf(page, await pdf.save());
  await page.getByLabel('Open password', { exact: true }).fill('scan-secret-1');
  await page.getByLabel('Confirm password', { exact: true }).fill('scan-secret-1');
  await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
  const locked = await downloadPdf(page);

  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, locked, 'locked.pdf');
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(/encrypted/i);
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  await page.getByRole('radio', { name: /Moderate/ }).check();
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(/encrypted/i);
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
});

test('compress works with keyboard and stays narrow-friendly', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const fitsViewport = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  await page.goto('/app/compress-pdf/');
  const privateRequests = trackPrivateRequests(page);
  await pickPdf(page, await textPdf());
  await expect(page.locator('[data-estimate-delta]')).toHaveText(/^-?\d+%$/, { timeout: 30_000 });
  expect(await fitsViewport()).toBe(true);
  const moderate = page.getByRole('radio', { name: /Moderate/ });
  await page.getByRole('radio', { name: /Basic/ }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(moderate).toBeChecked();
  const run = page.getByRole('button', { name: 'Compress PDF', exact: true });
  await run.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  expect(await fitsViewport()).toBe(true);
  const output = await downloadPdf(page);
  expect(output.length).toBeGreaterThan(0);
  expect(privateRequests).toEqual([]);
  expect(isMobile).toBeDefined();
});
