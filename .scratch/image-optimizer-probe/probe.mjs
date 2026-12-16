// Probe for the image-optimizer landing guide.
// Real tool: makeJellyTool slug 'image-optimizer' (src/tools/suite/registry.ts:3840,
// workflow 'workbench', liveRun false at makeTool level), handled by the shared
// batch/format branch in processImagesExtras (src/tools/suite/images-extras.ts:734-767)
// via processImagesWorkbenchSuite (images-workbench-suite.ts:134-135, extras first).
// That branch forces format 'webp' for this slug, clamps Quality (fallback 72),
// draws the decoded bitmap 1:1 onto a transparent canvas (no fill, no resize for
// this slug — resize is batch-images-only) and encodes with canvas.toBlob.
// Node has no canvas/WebP encoder, so this probe replicates the branch's decision
// logic verbatim (quality clamp, mime/ext, stemOf, meta, delivery, caps, picker
// singularity) and hand-rolls + re-decodes a 64x64 RGBA PNG (zlib + crc32).
// No browser byte counts are claimed: only the measured input fixture size is used.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { deflateSync, inflateSync } from 'node:zlib';

const repo = new URL('../../', import.meta.url);
const fixtureDir = new URL('../../tests/fixtures/examples/image-optimizer/', import.meta.url);
await mkdir(fixtureDir, { recursive: true });

// ---------- source-verbatim anchors (fail loudly if the pipeline changes) ----------
const extras = await readFile(new URL('src/tools/suite/images-extras.ts', repo), 'utf8');
const suite = await readFile(new URL('src/tools/suite/images-workbench-suite.ts', repo), 'utf8');
const registry = await readFile(new URL('src/tools/suite/registry.ts', repo), 'utf8');
const workbenchClient = await readFile(new URL('src/tools/workbench-client.ts', repo), 'utf8');
const workflow = await readFile(new URL('src/components/WorkbenchWorkflow.astro', repo), 'utf8');

assert.ok(
  extras.includes("const quality = Math.max(1, Math.min(100, Math.round(num('quality', slug === 'image-optimizer' ? 72 : 85)))) / 100"),
  'quality clamp line with optimizer fallback 72',
);
assert.ok(extras.includes("const format = slug === 'image-optimizer' ? 'webp'"), 'forced webp for optimizer');
assert.ok(extras.includes("Math.round(quality * 100)}% quality."), 'meta quality percent');
assert.ok(extras.includes('Image exceeds the 40-megapixel browser canvas limit.'), 'extras canvas cap message');
assert.ok(extras.includes("f.name.replace(/\\.[^.]+$/, '') || 'image'"), 'stemOf');
assert.ok(extras.includes("'converted-images.zip'"), 'shared-branch zip name');
assert.ok(suite.includes('const extra = await processImagesExtras(slug, values, files);'), 'extras runs first');

const branchStart = extras.indexOf("['image-convert', 'batch-convert'");
const branchEnd = extras.indexOf("slug === 'batch-rotate'", branchStart);
const branch = extras.slice(branchStart, branchEnd);
assert.ok(branchStart > 0 && branchEnd > branchStart, 'shared branch located');
assert.ok(!branch.includes('fillRect') && !branch.includes('fillStyle'), 'optimizer branch paints no fill (transparent canvas)');
assert.ok(branch.includes("slug === 'batch-images' && mode === 'resize'"), 'resize is batch-images-only, not optimizer');
assert.ok(!branch.includes('encodeGif') && !branch.includes('ANIM'), 'no animation encoder in branch (still output)');
assert.ok(branch.includes('ctx.drawImage(bitmap, 0, 0, w, h)'), 'single drawImage of decoded bitmap');

const regLine = registry.split('\n').find((l) => l.includes("slug: 'image-optimizer'"));
assert.ok(regLine, 'registry line for image-optimizer');
assert.ok(regLine.includes("id: 'quality', initial: 72"), 'registry quality initial 72');
assert.ok(!regLine.includes('multiple: true'), 'optimizer file field is NOT multiple (single-file picker)');
for (const ext of ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.bmp', '.svg', '.tiff', '.heic', '.ico', '.tga']) {
  assert.ok(regLine.includes(`"${ext}"`), `picker lists ${ext}`);
}
assert.ok(regLine.includes('liveRun: false'), 'registry liveRun false');
assert.ok(workbenchClient.includes("fileInput.multiple ? [...e.dataTransfer.files] : [e.dataTransfer.files[0]]"), 'drop takes first file only when not multiple');
assert.ok(workflow.includes('data-wb-run') && workflow.includes('data-wb-meta') && workflow.includes('multiple={field.multiple}'), 'workbench run/meta/multiple wiring');

// ---------- verbatim replicas from images-extras.ts ----------
const MAX_PIXELS = 40_000_000; // line 4
const MAX_FILES = 20; // line 5

// num() helper, lines 296-299
const num = (values, k, fallback = 0) => {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
};
// Line 737 verbatim for slug === 'image-optimizer' (fallback 72), then /100.
const qualityArg = (values) => Math.max(1, Math.min(100, Math.round(num(values, 'quality', 72)))) / 100;
// Line 736: format forced to webp for this slug, whatever values.format says.
const formatFor = (values) => 'webp';
// Lines 23-29
const mimeFor = (format) => (format === 'jpg' || format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png');
const extFor = (format) => (format === 'jpeg' ? 'jpg' : format);
// Line 301
const stemOf = (name) => name.replace(/\.[^.]+$/, '') || 'image';
// Line 756
const outputFilename = (name, format) => `${stemOf(name)}.${extFor(format)}`;
// Lines 761-764 optimizer meta (no byte counts, no dimensions):
const metaFor = (count, quality) =>
  `Optimized ${count} image(s) to WebP at ${Math.round(quality * 100)}% quality.`;
// Lines 757-764 processor delivery (shared branch): 1 -> own download, 2+ -> ZIP only.
const processorDeliveryFor = (count) =>
  count === 0 ? 'error: Choose at least one image first.' : count === 1 ? 'single-download' : 'converted-images.zip';
// Picker delivery for THIS slug: file field has no multiple, drop keeps files[0] only.
const pickerDeliveryFor = (count) => (count === 0 ? 'error: Choose at least one image first.' : 'single-download (one file per run)');
// Line 32: loadBitmaps decodes files.slice(0, MAX_FILES)
const decodedCount = (count) => Math.min(count, MAX_FILES);
// Line 8: makeCanvas cap (extras message; suite wrapper has a different message but runs second)
const canvasCapError = (w, h) => (w * h > MAX_PIXELS ? 'Image exceeds the 40-megapixel browser canvas limit.' : null);
// Dimensions for optimizer: lines 747-754, w/h stay bitmap.width/height (resize branch is batch-images only).
const outputSize = (bitmap) => ({ width: bitmap.width, height: bitmap.height });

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

const W = 64; const H = 64;
const fixturePixel = (x, y) => {
  if (x === 56 && y === 32) return [0, 64, 255, 128]; // one half-transparent blue pixel in the clear strip
  if (x >= 52) return [255, 0, 255, 0]; // fully transparent strip (stored magenta must not become visible)
  return [x * 4, y * 4, 128, 255]; // opaque gradient: R=x*4, G=y*4, B=128
};
const pngBytes = encodePng(W, H, fixturePixel);
await writeFile(new URL('probe-gradient.png', fixtureDir), pngBytes);
const decoded = decodePng(pngBytes);
assert.equal(decoded.width, W); assert.equal(decoded.height, H);
assert.deepEqual(decoded.pixel(8, 12), [32, 48, 128, 255]);
assert.deepEqual(decoded.pixel(51, 63), [204, 252, 128, 255]);
assert.deepEqual(decoded.pixel(60, 8), [255, 0, 255, 0]);
assert.deepEqual(decoded.pixel(56, 32), [0, 64, 255, 128]);
assert.deepEqual(outputSize({ width: W, height: H }), { width: 64, height: 64 });

// ---------- cases ----------
const qualityInputs = [0, 1, 50, 72, 72.4, 72.6, 85.6, 100, 101, -5];
const qualityCases = qualityInputs.map((input) => {
  const arg = qualityArg({ quality: input });
  return { input, toBlobArg: arg, effectivePercent: Math.round(arg * 100) };
});
assert.deepEqual(qualityCases.map((c) => c.toBlobArg), [0.01, 0.01, 0.5, 0.72, 0.72, 0.73, 0.86, 1, 1, 0.01]);
assert.equal(qualityArg({}), 0.72, 'missing quality falls back to 72');
assert.equal(qualityArg({ quality: 'abc' }), 0.72, 'non-numeric quality falls back to 72');
assert.equal(formatFor({ format: 'png' }), 'webp', 'optimizer ignores any format value; always webp');

const formatCase = {
  slug: 'image-optimizer',
  format: formatFor({}),
  mime: mimeFor(formatFor({})),
  extension: extFor(formatFor({})),
  qualityApplies: true,
  losslessSwitch: false,
  keepsAlpha: true, // WebP carries alpha; branch paints no fill before encoding
  resizes: false,
  outputFrames: 1,
};

const filenameCases = [
  ['probe-gradient.png', 'webp'], ['archive.tar.png', 'webp'], ['holiday.jpg', 'webp'],
  ['photo', 'webp'], ['.png', 'webp'], ['my.photo.JPEG', 'webp'],
].map(([input, format]) => ({ input, format, output: outputFilename(input, format) }));
assert.equal(outputFilename('archive.tar.png', 'webp'), 'archive.tar.webp');
assert.equal(outputFilename('.png', 'webp'), 'image.webp');
assert.equal(outputFilename('photo', 'webp'), 'photo.webp');

const metaCases = [
  { label: 'default 72, one file', qualityInput: 72, files: 1, meta: metaFor(1, qualityArg({ quality: 72 })) },
  { label: 'typed 101 clamps to 100', qualityInput: 101, files: 1, meta: metaFor(1, qualityArg({ quality: 101 })) },
  { label: 'typed 0 clamps to 1', qualityInput: 0, files: 1, meta: metaFor(1, qualityArg({ quality: 0 })) },
  { label: 'typed 72.6 rounds to 73', qualityInput: 72.6, files: 1, meta: metaFor(1, qualityArg({ quality: 72.6 })) },
];
assert.equal(metaCases[0].meta, 'Optimized 1 image(s) to WebP at 72% quality.');
assert.ok(metaCases.every((c) => !/byte|KB|×/.test(c.meta)), 'meta reports no bytes and no dimensions');

const pickerCases = [
  { files: 0, pickerDelivery: pickerDeliveryFor(0), processorDelivery: processorDeliveryFor(0), meta: null },
  { files: 1, pickerDelivery: pickerDeliveryFor(1), processorDelivery: processorDeliveryFor(1), meta: metaFor(1, 0.72) },
  { files: 3, pickerDelivery: pickerDeliveryFor(1), processorDelivery: processorDeliveryFor(3), meta: `${metaFor(3, 0.72)} Delivered as ZIP.` },
];
assert.equal(decodedCount(21), 20);
assert.equal(canvasCapError(7000, 6000), 'Image exceeds the 40-megapixel browser canvas limit.');
assert.equal(canvasCapError(W, H), null);

const cases = {
  slug: 'image-optimizer',
  generatedBy: '.scratch/image-optimizer-probe/probe.mjs',
  workflow: {
    type: "workbench (makeJellyTool, workflow 'workbench') — NOT conversionDefinition/BrowserWorkflow",
    registry: 'src/tools/suite/registry.ts:3840 (fields: file single (no multiple), quality initial 72, liveRun false at makeTool level)',
    processor: 'src/tools/suite/images-extras.ts:734-767 via processImagesWorkbenchSuite (images-workbench-suite.ts:134-135)',
    runSelector: '[data-wb-run], [data-run]',
    runLabel: 'Image Optimizer (registry action; WorkbenchWorkflow.astro:274-276)',
    error: "getByRole('alert') (WorkbenchWorkflow.astro:271)",
    metaSelector: '[data-wb-meta]',
    downloadLink: 'Download <filename>',
    fields: {
      file: '#wb-image-optimizer-file (input[type=file], NOT multiple; drop keeps first file only, workbench-client.ts:296)',
      quality: '#wb-image-optimizer-quality (spinbutton, label Quality, initial 72, no min/max in registry)',
    },
  },
  sourceRefs: {
    forcedWebp: "images-extras.ts:736 slug === 'image-optimizer' ? 'webp' (ignores values.format)",
    qualityClamp: "images-extras.ts:737 Math.max(1, Math.min(100, Math.round(num('quality', 72)))) / 100 for this slug; num() lines 296-299 falls back to 72 when non-numeric",
    encode: 'images-extras.ts:755 toBlob(canvas, mime, quality); toBlob wrapper lines 17-21; mimeFor image/webp lines 23-25',
    extForWebp: "images-extras.ts:27-29 extFor('webp') === 'webp'",
    stemOf: 'images-extras.ts:301',
    filename: 'images-extras.ts:756 `${stemOf}.${extFor(format)}` — always .webp here',
    meta: 'images-extras.ts:761-764 `Optimized ${files.length} image(s) to WebP at ${Math.round(quality*100)}% quality.` (+ ` Delivered as ZIP.` when zipEntries)',
    dimensions: 'images-extras.ts:747-754 w/h stay bitmap.width/height for optimizer; resize branch (749-752) is slug batch-images only; no width/height fields in registry',
    alpha: 'branch creates transparent canvas via makeCanvas (lines 7-15), paints no fill (asserted: no fillRect/fillStyle in branch), drawImage once (754), encodes image/webp (755) which carries alpha; RGB is lossy at Quality',
    animation: 'one decoded bitmap drawn once and encoded via canvas.toBlob (17-21, 754-755): a single still WebP; no frame loop/animated encoder in branch (asserted), even though the WebP format itself can carry animation',
    metadata: 'processor never copies source bytes through: createImageBitmap decode (loadBitmaps line 32) -> canvas pixels -> fresh toBlob; source EXIF/XMP/etc are not carried into the output blob',
    zip: "images-extras.ts:764 'converted-images.zip' in the shared branch, reachable only with 2+ files passed to the processor; this slug picker is single-file (no multiple in registry:3840; drop keeps [0] at workbench-client.ts:296)",
    canvasCap: 'images-extras.ts:4,8 (40,000,000 px; "Image exceeds the 40-megapixel browser canvas limit.") — extras runs before the suite wrapper (images-workbench-suite.ts:134)',
    decodeSlice: 'images-extras.ts:31-32 loadBitmaps decodes files.slice(0, 20) (processor-level; picker passes at most 1)',
    errors: 'images-extras.ts:735 "Choose at least one image first."; line 8 canvas cap; line 19 "Could not encode image."; undecodable file rejects at createImageBitmap (line 32)',
    descriptionFlag: 'registry description "Image Optimizer — One-click WebP optimization for the web." (registry.ts:3840) vs code: no resize, no target-size, no lossless switch, no byte report in meta, single-file picker despite shared ZIP branch — "optimizer" here means WebP re-encode at a Quality you set, dimensions unchanged (flagged, no shared edits)',
  },
  qualityCases,
  qualityFallbacks: [
    { input: '(missing)', toBlobArg: qualityArg({}), effectivePercent: 72 },
    { input: 'abc', toBlobArg: qualityArg({ quality: 'abc' }), effectivePercent: 72 },
  ],
  formatCase,
  filenameCases,
  metaCases,
  metaNote: 'Meta reports count, WebP and effective quality percent only — no before/after bytes, no dimensions, no savings percent (asserted).',
  pickerCases,
  caps: { maxFilesDecodedProcessorLevel: decodedCount(21), pickerFilesPerRun: 1, canvasCap: canvasCapError(7000, 6000), fixtureCapError: canvasCapError(W, H) },
  fixture: {
    name: 'probe-gradient.png', width: W, height: H, bytes: pngBytes.length,
    pixels: {
      opaqueGradient_8_12: decoded.pixel(8, 12),
      opaqueGradient_51_63: decoded.pixel(51, 63),
      transparent_60_8: decoded.pixel(60, 8),
      semiBlue_56_32: decoded.pixel(56, 32),
    },
  },
};
await writeFile(new URL('cases.json', fixtureDir), `${JSON.stringify(cases, null, 2)}\n`);
console.log(JSON.stringify({ fixtureBytes: pngBytes.length, width: W, height: H, quality: qualityCases.map((c) => [c.input, c.toBlobArg]), meta: metaCases.map((c) => c.meta), filenames: filenameCases, picker: pickerCases }, null, 2));
console.log('wrote tests/fixtures/examples/image-optimizer/cases.json + probe-gradient.png');
