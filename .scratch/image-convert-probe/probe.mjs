// Probe for the image-convert landing guide.
// Real tool: makeJellyTool slug 'image-convert' (src/tools/suite/registry.ts:3839,
// workflow 'workbench'), handled by the shared batch branch in
// processImagesExtras (src/tools/suite/images-extras.ts:734-767). It decodes
// with createImageBitmap, draws 1:1 onto a fresh canvas and encodes with
// canvas.toBlob. Node has no canvas, so this probe replicates that branch's
// decision logic verbatim (quality clamp, mime/ext, stemOf, delivery/ZIP,
// caps) and hand-rolls + re-decodes a tiny RGBA PNG (zlib + crc32) for the
// alpha pixels. No sharp, no Magick: no browser byte sizes are claimed.
// Contrast cases quote the separate Magick conversionDefinition pipeline
// (image-codecs.ts / process-image.ts) that serves the *-to-* slugs, NOT this
// slug, so the landing never imports its white flatten or SVG sizing rules.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { deflateSync, inflateSync } from 'node:zlib';

const repo = new URL('../../', import.meta.url);
const fixtureDir = new URL('../../tests/fixtures/examples/image-convert/', import.meta.url);
await mkdir(fixtureDir, { recursive: true });

// ---------- source-verbatim anchors (fail loudly if the pipeline changes) ----------
const extras = await readFile(new URL('src/tools/suite/images-extras.ts', repo), 'utf8');
const codecs = await readFile(new URL('src/tools/image/image-codecs.ts', repo), 'utf8');
const processImage = await readFile(new URL('src/tools/image/process-image.ts', repo), 'utf8');
const formats = await readFile(new URL('src/tools/image/formats.ts', repo), 'utf8');
const registry = await readFile(new URL('src/tools/suite/registry.ts', repo), 'utf8');
const workbench = await readFile(new URL('src/components/WorkbenchWorkflow.astro', repo), 'utf8');

assert.ok(extras.includes("Math.max(1, Math.min(100, Math.round(num('quality', slug === 'image-optimizer' ? 72 : 85)))) / 100"), 'quality clamp line');
assert.ok(extras.includes("format === 'jpg' || format === 'jpeg' ? 'image/jpeg'"), 'mimeFor');
assert.ok(extras.includes("f.name.replace(/\\.[^.]+$/, '') || 'image'"), 'stemOf');
assert.ok(extras.includes("'converted-images.zip'"), 'zip name');
assert.ok(extras.includes('Image exceeds the 40-megapixel browser canvas limit.'), 'canvas cap message');
const branchStart = extras.indexOf("['image-convert', 'batch-convert'");
const branchEnd = extras.indexOf("slug === 'batch-rotate'", branchStart);
const branch = extras.slice(branchStart, branchEnd);
assert.ok(branchStart > 0 && branchEnd > branchStart, 'branch located');
assert.ok(!branch.includes('fillRect') && !branch.includes('fillStyle'), 'image-convert branch paints no background fill');
assert.ok(codecs.includes('MagickColors.White'), 'Magick pipeline flatten bg (contrast only)');
assert.ok(processImage.includes('async function rasterizeSvg'), 'rasterizeSvg exists (other pipeline)');
assert.ok(formats.includes('maxDimension = 4096') && formats.includes('maxPixels = 12_500_000'), 'Magick caps (contrast)');
assert.ok(registry.includes("slug: 'image-convert'") && registry.includes('values: ["png","jpg","webp"]'), 'registry fields');
assert.ok(workbench.includes('data-wb-run') && workbench.includes('role="alert"'), 'workbench run/alert');

// ---------- verbatim replicas from images-extras.ts ----------
const MAX_PIXELS = 40_000_000; // line 4
const MAX_FILES = 20; // line 5

// num() helper, lines 296-299
const num = (values, k, fallback = 0) => {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
};
// Line 737: quality rounded + clamped 1-100, then /100 for canvas.toBlob.
// (Fallback 85 here because slug is image-convert, not image-optimizer.)
const qualityArg = (values) => Math.max(1, Math.min(100, Math.round(num(values, 'quality', 85)))) / 100;
// Lines 23-29
const mimeFor = (format) => (format === 'jpg' || format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png');
const extFor = (format) => (format === 'jpeg' ? 'jpg' : format);
// Line 301
const stemOf = (name) => name.replace(/\.[^.]+$/, '') || 'image';
// Line 756
const outputFilename = (name, format) => `${stemOf(name)}.${extFor(format)}`;
// Lines 761-764 (image-convert is not image-optimizer)
const metaFor = (count, format) => `Converted ${count} image(s) to ${format.toUpperCase()}.${count > 1 ? ' Delivered as ZIP.' : ''}`;
// Line 757-764 delivery decision for this slug: 1 file -> own download, 2+ -> ZIP only.
const deliveryFor = (count) => (count === 1 ? 'single-download' : count > 1 ? 'converted-images.zip' : 'error: Choose at least one image first.');
// Line 32: loadBitmaps decodes files.slice(0, MAX_FILES)
const decodedCount = (count) => Math.min(count, MAX_FILES);
// Line 8: makeCanvas cap
const canvasCapError = (w, h) => (w * h > MAX_PIXELS ? 'Image exceeds the 40-megapixel browser canvas limit.' : null);
// canvas.toBlob quality semantics: the quality argument applies to image/jpeg
// and image/webp only; a PNG encoder ignores it. The tool passes the same
// number for every format (line 755), so PNG receives it and ignores it.
const effectiveQuality = (format, arg) => (format === 'png' ? null : arg);

// Alpha models. This slug's branch creates a fresh transparent canvas,
// paints NO fill (asserted above), draws the bitmap once, then encodes:
// JPEG cannot store alpha, so a transparent pixel must be substituted by the
// encoder; over the transparent-black canvas the premultiplied model is
// src*a/255 over (0,0,0). The Magick *-to-jpg pipeline instead composites on
// white (image-codecs.ts:262-264) — quoted here only as a contrast case.
const overTransparentBlack = ([r, g, b, a]) => [r, g, b].map((c) => Math.round((c * a) / 255));
const overWhiteMagickContrast = ([r, g, b, a]) => [r, g, b].map((c) => Math.round((c * a) / 255 + 255 * (1 - a / 255)));

// rasterizeSvg size replica (process-image.ts:24-33) — svg-to-* pipeline ONLY.
function rasterizeSvgSize(attrs, viewBoxStr) {
  const viewBox = viewBoxStr?.trim().split(/[\s,]+/).map(Number);
  const length = (name, idx) => {
    const value = attrs[name]?.trim();
    if (!value || /^\d+(?:\.\d+)?%$/.test(value)) return viewBox?.[idx];
    return /^\d+(?:\.\d+)?(?:px)?$/.test(value) ? parseFloat(value) : undefined;
  };
  const width = Math.round(length('width', 2) ?? 0);
  const height = Math.round(length('height', 3) ?? 0);
  if (!width || !height || width < 0 || height < 0) return { error: 'invalid' };
  if (width > 4096 || height > 4096 || width * height > 12_500_000) return { error: 'dimensions' };
  return { width, height };
}
// image-convert SVG path: loadBitmaps -> createImageBitmap(file) (line 32);
// makeCanvas(bitmap.width, bitmap.height) (lines 747-754). Decoded size passes
// through; no size fields exist in this tool to override it.
const imageConvertSize = (decoded) => ({ width: decoded.width, height: decoded.height });

// ---------- hand-rolled PNG (zlib + crc32), decoded back in Node ----------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(width, height, pixelAt) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const row = y * (1 + width * 4);
    raw[row] = 0; // filter: none
    for (let x = 0; x < width; x += 1) raw.set(pixelAt(x, y), row + 1 + x * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}
function decodePng(buf) {
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'PNG signature');
  let off = 8; let width; let height; const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off); const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); assert.equal(data[8], 8); assert.equal(data[9], 6); }
    if (type === 'IDAT') idat.push(data);
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const pixel = (x, y) => {
    const row = y * (1 + width * 4);
    assert.equal(raw[row], 0, 'filter none');
    return [...raw.subarray(row + 1 + x * 4, row + 1 + x * 4 + 4)];
  };
  return { width, height, pixel };
}

const W = 32; const H = 24;
const fixturePixel = (x, y) => {
  if (x === 24 && y === 12) return [0, 64, 255, 128]; // semi-transparent blue
  if (x < 16) return [204, 32, 32, 255]; // opaque red left half
  return [255, 0, 255, 0]; // fully transparent, stored magenta (colour must not survive flattening)
};
const pngBytes = encodePng(W, H, fixturePixel);
await writeFile(new URL('probe-alpha.png', fixtureDir), pngBytes);
const decoded = decodePng(pngBytes);
assert.equal(decoded.width, W); assert.equal(decoded.height, H);
assert.deepEqual(decoded.pixel(8, 12), [204, 32, 32, 255]);
assert.deepEqual(decoded.pixel(20, 4), [255, 0, 255, 0]);
assert.deepEqual(decoded.pixel(24, 12), [0, 64, 255, 128]);

// ---------- cases ----------
const qualityInputs = [0, 1, 50, 85, 85.6, 100, 101, -5];
const qualityCases = qualityInputs.map((input) => {
  const arg = qualityArg({ quality: input });
  return {
    input,
    toBlobArg: arg,
    effectiveForPng: effectiveQuality('png', arg),
    effectiveForJpg: effectiveQuality('jpg', arg),
    effectiveForWebp: effectiveQuality('webp', arg),
  };
});
assert.deepEqual(qualityCases.map((c) => c.toBlobArg), [0.01, 0.01, 0.5, 0.85, 0.86, 1, 1, 0.01]);
assert.equal(qualityArg({}), 0.85, 'missing quality falls back to 85');
assert.equal(qualityArg({ quality: 'abc' }), 0.85, 'non-numeric quality falls back to 85 (num() + slug fallback)');
assert.ok(qualityCases.every((c) => c.effectiveForPng === null), 'PNG ignores quality at every setting');

const formatCases = ['png', 'jpg', 'webp'].map((format) => ({
  format,
  mime: mimeFor(format),
  extension: extFor(format),
  qualityApplies: format !== 'png',
  lossyInThisTool: format !== 'png', // canvas has no lossless-WebP switch here; a numeric quality is always passed
  keepsAlpha: format !== 'jpg',
}));

const alphaPixels = {
  opaqueRed: [204, 32, 32, 255],
  transparentStoredMagenta: [255, 0, 255, 0],
  semiBlue: [0, 64, 255, 128],
};
const alphaCases = Object.entries(alphaPixels).map(([name, rgba]) => ({
  name,
  rgba,
  overTransparentCanvasModel: overTransparentBlack(rgba),
  overWhiteMagickPipelineContrastOnly: overWhiteMagickContrast(rgba),
}));
assert.deepEqual(overTransparentBlack(alphaPixels.transparentStoredMagenta), [0, 0, 0]);
assert.deepEqual(overWhiteMagickContrast(alphaPixels.transparentStoredMagenta), [255, 255, 255]);
assert.deepEqual(overTransparentBlack(alphaPixels.semiBlue), [0, 32, 128]);
assert.deepEqual(overWhiteMagickContrast(alphaPixels.semiBlue), [127, 159, 255]);

const filenameCases = [
  ['probe-alpha.png', 'webp'], ['probe-alpha.png', 'jpg'], ['probe-alpha.png', 'png'],
  ['archive.tar.png', 'jpg'], ['archive.tar.png', 'webp'],
  ['photo', 'png'], ['.png', 'webp'], ['my.photo.JPEG', 'jpg'],
].map(([input, format]) => ({ input, format, output: outputFilename(input, format) }));
assert.equal(outputFilename('archive.tar.png', 'webp'), 'archive.tar.webp');
assert.equal(outputFilename('.png', 'webp'), 'image.webp');

const svgContrastCases = [
  { label: 'explicit px attrs', attrs: { width: '640', height: '480' }, viewBox: null },
  { label: 'percent attrs fall back to viewBox', attrs: { width: '100%', height: '100%' }, viewBox: '0 0 300 200' },
  { label: 'viewBox only', attrs: {}, viewBox: '0 0 24 24' },
  { label: 'fractional px rounds', attrs: { width: '50.6px', height: '20.4px' }, viewBox: null },
  { label: 'em units rejected', attrs: { width: '10em', height: '10' }, viewBox: null },
  { label: 'over 4096 side rejected', attrs: { width: '5000', height: '5000' }, viewBox: null },
].map((c) => ({ ...c, rasterizeSvgResult: rasterizeSvgSize(c.attrs, c.viewBox) }));
assert.deepEqual(rasterizeSvgSize({ width: '100%', height: '100%' }, '0 0 300 200'), { width: 300, height: 200 });

const multiCases = [
  { files: 0, delivery: deliveryFor(0), meta: null },
  { files: 1, delivery: deliveryFor(1), meta: metaFor(1, 'png') },
  { files: 3, delivery: deliveryFor(3), meta: metaFor(3, 'webp') },
];
assert.equal(decodedCount(21), 20);
assert.equal(canvasCapError(7000, 6000), 'Image exceeds the 40-megapixel browser canvas limit.');
assert.equal(canvasCapError(W, H), null);

const cases = {
  slug: 'image-convert',
  generatedBy: '.scratch/image-convert-probe/probe.mjs',
  workflow: {
    type: "workbench (makeJellyTool, workflow 'workbench') — NOT conversionDefinition/BrowserWorkflow",
    registry: 'src/tools/suite/registry.ts:3839 (fields: file multiple, format png|jpg|webp initial png, quality initial 85, liveRun false at makeTool level)',
    processor: 'src/tools/suite/images-extras.ts:734-767 via processImagesWorkbenchSuite',
    runSelector: '[data-wb-run], [data-run]',
    runLabel: 'Image Converter (registry action; WorkbenchWorkflow.astro:274-276)',
    error: "getByRole('alert') (WorkbenchWorkflow.astro:271)",
    metaSelector: '[data-wb-meta]',
    downloadLink: 'Download <filename>',
    fields: { format: '#wb-image-convert-format (select png/jpg/webp)', quality: '#wb-image-convert-quality (spinbutton, label Quality, initial 85, no min/max in registry)' },
  },
  sourceRefs: {
    qualityClamp: 'images-extras.ts:737 Math.max(1, Math.min(100, Math.round(num(quality, 85)))) / 100',
    encode: 'images-extras.ts:755 toBlob(canvas, mime, quality); toBlob wrapper lines 17-21',
    mimeFor: 'images-extras.ts:23-25', extFor: 'images-extras.ts:27-29',
    stemOf: 'images-extras.ts:301', filename: 'images-extras.ts:756',
    meta: 'images-extras.ts:761-764', zip: "images-extras.ts:764 'converted-images.zip'; zip.ts stored entries",
    canvasCap: 'images-extras.ts:4,8 (40,000,000 px)', decodeSlice: 'images-extras.ts:31-32 (first 20 files)',
    noFill: 'branch images-extras.ts:734-767 contains no fillRect/fillStyle (asserted); contrast Magick white at image-codecs.ts:262-264',
    svgHere: 'images-extras.ts:32 createImageBitmap + 747-754 canvas at bitmap size; rasterizeSvg (process-image.ts:15-62) serves svg-to-* slugs only',
    descriptionFlag: 'registry description "Convert between PNG, JPEG and WebP." names only the three outputs; picker lists 12 input extensions and the branch also does multi-file ZIP — understates inputs/batching (flagged, no shared edits)',
  },
  qualityCases,
  formatCases,
  alphaCases,
  alphaNote: 'This slug paints no flatten background. PNG keeps alpha; WebP keeps alpha; JPG cannot store it, so the encoder substitutes a background (transparent-black canvas model shown). The white composite belongs to the Magick *-to-jpg pipeline (image-codecs.ts:263), not this tool.',
  filenameCases,
  svg: {
    imageConvertRule: 'Decoded-bitmap size passes through unchanged (createImageBitmap -> canvas bitmap.width x bitmap.height); this tool has no width/height fields. Intrinsic size is the browser decoder’s.',
    example: imageConvertSize({ width: 300, height: 200 }),
    rasterizeSvgContrastOnly: svgContrastCases,
  },
  multiFileCases: multiCases,
  caps: { maxFilesDecoded: decodedCount(21), canvasCap: canvasCapError(7000, 6000), fixtureCapError: canvasCapError(W, H) },
  fixture: {
    name: 'probe-alpha.png', width: W, height: H, bytes: pngBytes.length,
    pixels: { opaqueRed_8_12: decoded.pixel(8, 12), transparent_20_4: decoded.pixel(20, 4), semiBlue_24_12: decoded.pixel(24, 12) },
  },
};
await writeFile(new URL('cases.json', fixtureDir), `${JSON.stringify(cases, null, 2)}\n`);
console.log(JSON.stringify({ fixtureBytes: pngBytes.length, quality: qualityCases.map((c) => [c.input, c.toBlobArg]), formats: formatCases, alpha: alphaCases, filenames: filenameCases, svgContrast: svgContrastCases, multi: multiCases }, null, 2));
console.log('wrote tests/fixtures/examples/image-convert/cases.json + probe-alpha.png');
