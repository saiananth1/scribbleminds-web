// Probe for batch-images landing worked example.
// Honest equivalent: the live tool decodes with createImageBitmap and encodes
// with canvas.toBlob (src/tools/suite/images-extras.ts, batch branch lines
// 734-767). Node has no canvas here, so this probe uses sharp at the same
// output dimensions, format and clamped quality. Browser canvas byte counts
// will differ; dimensions, format, alpha and the resize/convert/compress
// branch logic mirrored below are the checkable invariants.
//
// Processor logic mirrored from code (registry: src/tools/suite/registry.ts):
//   mode initial 'convert' values [convert, resize, compress]
//   format initial 'webp' values [webp, png, jpg], quality initial 82,
//   width initial 1600
//   quality = clamp(round(num(quality,85)),1,100)/100
//   resize branch ONLY when slug=batch-images && mode='resize' && width>0:
//     w = targetWidth; h = round(targetWidth * bitmap.height / bitmap.width)
//     (no min() guard -> widths below target are UPSCALED to exactly target)
//   convert/compress: w,h = bitmap dims (width field ignored)
//   makeCanvas caps OUTPUT w*h at 40,000,000 -> 'Image exceeds ...'
//   MAX_FILES=20 decoded (slice), loop over all chosen files.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const fixtureDir = new URL('../../tests/fixtures/examples/batch-images/', import.meta.url);
const outDir = new URL('./out/', import.meta.url);
await mkdir(fixtureDir, { recursive: true });
await mkdir(outDir, { recursive: true });

function rawPng(width, height, px) {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const o = (y * width + x) * 4;
      const [r, g, b, a] = px(x, y);
      data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = a;
    }
  }
  return sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

const inputs = [
  {
    name: 'wide-scene.png', width: 480, height: 240,
    make: () => rawPng(480, 240, (x, y) => [
      Math.round((x / 479) * 255),
      Math.round((y / 239) * 255),
      ((Math.floor(x / 40) + Math.floor(y / 40)) % 2) ? 190 : 70,
      255,
    ]),
  },
  {
    name: 'tall-icon.png', width: 160, height: 320,
    make: () => rawPng(160, 320, (x, y) => {
      if ((x < 20 && y < 20) || (x >= 140 && y < 20) || (x < 20 && y >= 300) || (x >= 140 && y >= 300)) return [0, 0, 0, 0];
      if (x >= 60 && x < 100 && y >= 140 && y < 180) return [255, 255, 255, 255];
      return [26, 152, 80, 255];
    }),
  },
  {
    name: 'tiny-dot.png', width: 80, height: 80,
    make: () => rawPng(80, 80, (x, y) => {
      if (x >= 30 && x < 50 && y >= 30 && y < 50) return [17, 17, 17, 255];
      return [224, 122, 26, 255];
    }),
  },
];

// --- mirror of processor branch ---
const MAX_PIXELS = 40_000_000;
function dimsFor(mode, targetWidth, bw, bh) {
  if (mode === 'resize' && targetWidth > 0) {
    return { w: targetWidth, h: Math.round((targetWidth * bh) / bw) };
  }
  return { w: bw, h: bh };
}
function clampQuality(q) { return Math.max(1, Math.min(100, Math.round(q))); }

async function encode(inputBytes, bw, bh, mode, width, format, quality) {
  const { w, h } = dimsFor(mode, Math.round(width), bw, bh);
  if (w * h > MAX_PIXELS) throw new Error('Image exceeds the 40-megapixel browser canvas limit.');
  const q = clampQuality(quality);
  let pipe = sharp(inputBytes);
  if (w !== bw || h !== bh) pipe = pipe.resize(w, h);
  let out;
  if (format === 'webp') out = await pipe.webp({ quality: q }).toBuffer();
  else if (format === 'jpg') out = await pipe.jpeg({ quality: q }).toBuffer();
  else out = await pipe.png().toBuffer();
  const meta = await sharp(out).metadata();
  return { w, h, out, meta, quality: q };
}

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}

const written = [];
for (const input of inputs) {
  const bytes = await input.make();
  await writeFile(new URL(input.name, fixtureDir), bytes);
  written.push({ name: input.name, bytes: bytes.length, width: input.width, height: input.height });
  console.log(`fixture ${input.name} ${bytes.length}B ${input.width}x${input.height}`);
}

const rows = [];
for (const input of inputs) {
  const bytes = await readFile(new URL(input.name, fixtureDir));
  // Worked example: Mode=resize, Width=200, Format=png, Quality=82 (png: quality n/a)
  const r = await encode(bytes, input.width, input.height, 'resize', 200, 'png', 82);
  const stem = input.name.replace(/\.[^.]+$/, '');
  await writeFile(new URL(`${stem}.png`, outDir), r.out);
  const direction = r.w < input.width ? 'downscale' : r.w > input.width ? 'UPSCALE' : 'same width';
  const row = {
    input: input.name, inputBytes: bytes.length,
    inputDims: `${input.width}x${input.height}`,
    mode: 'resize', targetWidth: 200, format: 'png', quality: 82,
    output: `${stem}.png`, outputBytes: r.out.length,
    outputDims: `${r.meta.width}x${r.meta.height}`, outputFormat: r.meta.format,
    hasAlpha: !!r.meta.hasAlpha, direction,
  };
  rows.push(row);
  console.log(JSON.stringify(row));
}

// Convert vs compress at defaults (webp, 82): processor uses one code path;
// only 'resize' branches on mode, so outputs must match byte-for-byte here.
for (const input of inputs) {
  const bytes = await readFile(new URL(input.name, fixtureDir));
  const conv = await encode(bytes, input.width, input.height, 'convert', 1600, 'webp', 82);
  const comp = await encode(bytes, input.width, input.height, 'compress', 1600, 'webp', 82);
  console.log(JSON.stringify({
    input: input.name, mode: 'convert|compress', format: 'webp', quality: 82,
    dims: `${conv.meta.width}x${conv.meta.height}`, bytes: conv.out.length,
    formatOut: conv.meta.format, identicalBytes: conv.out.equals(comp.out),
    width1600Ignored: conv.meta.width === input.width,
  }));
}

// Resize with Width=0 -> branch requires targetWidth>0, dims unchanged.
for (const input of inputs) {
  const bytes = await readFile(new URL(input.name, fixtureDir));
  const r = await encode(bytes, input.width, input.height, 'resize', 0, 'png', 82);
  console.log(JSON.stringify({
    input: input.name, mode: 'resize', targetWidth: 0, format: 'png',
    dims: `${r.meta.width}x${r.meta.height}`, bytes: r.out.length,
    unchanged: r.meta.width === input.width && r.meta.height === input.height,
  }));
}

// Height rounding (formula only): 301x201 at width 200 -> round(200*201/301)=134
console.log(JSON.stringify({ roundingCase: '301x201@200', expected: dimsFor('resize', 200, 301, 201) }));
console.log(JSON.stringify({ roundingCase: '480x240@201', expected: dimsFor('resize', 201, 480, 240) }));

// Pixel spot-checks on the resize-to-png outputs.
const wideOut = await readFile(new URL('./out/wide-scene.png', import.meta.url));
const tallOut = await readFile(new URL('./out/tall-icon.png', import.meta.url));
const tinyOut = await readFile(new URL('./out/tiny-dot.png', import.meta.url));
console.log('wide-scene.png pixel(100,50)', await pixel(wideOut, 100, 50));
console.log('tall-icon.png pixel(8,8) transparent corner', await pixel(tallOut, 8, 8));
console.log('tall-icon.png pixel(100,200) white centre', await pixel(tallOut, 100, 200));
console.log('tall-icon.png pixel(60,100) teal field', await pixel(tallOut, 60, 100));
console.log('tiny-dot.png pixel(20,20) orange field', await pixel(tinyOut, 20, 20));
console.log('tiny-dot.png pixel(100,100) dark centre', await pixel(tinyOut, 100, 100));

// Output-canvas cap: a 7000x6000 input (42MP) in convert mode is refused,
// and resize to width 7000 is equally refused (7000x6000 output).
try {
  await encode(Buffer.from('x'), 7000, 6000, 'convert', 1600, 'webp', 82);
  console.log(JSON.stringify({ capConvert: 'NO ERROR (unexpected)' }));
} catch (e) { console.log(JSON.stringify({ capConvert: e.message })); }
try {
  await encode(Buffer.from('x'), 7000, 6000, 'resize', 7000, 'png', 82);
  console.log(JSON.stringify({ capResize7000: 'NO ERROR (unexpected)' }));
} catch (e) { console.log(JSON.stringify({ capResize7000: e.message })); }
// ...but resize 7000x6000 to width 1600 -> 1600x1371 = 2,193,600px, under cap.
console.log(JSON.stringify({ resizeHugeTo1600: dimsFor('resize', 1600, 7000, 6000), pixels: 1600 * Math.round((1600 * 6000) / 7000) }));

await writeFile(new URL('./probe-rows.json', import.meta.url), JSON.stringify({ fixtures: written, resizePng200: rows }, null, 2));
console.log('fixtures written to tests/fixtures/examples/batch-images/');
