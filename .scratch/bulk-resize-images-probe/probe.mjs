import { mkdir, writeFile, copyFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import path from 'node:path';

// Code refs (verified before writing):
// - src/tools/image/image-edits.ts:30-37 resizeFromFields: scale mode -> factor; exact+both -> resize(w,h);
//   otherwise scale = min(width/w, height/h) with undefined treated as Infinity (Fit, and Exact with one side).
// - image-edits.ts:19-23 resize(): MagickGeometry `${w}x${h}!` Lanczos; scale(): Math.max(1, Math.round(dim*factor)).
// - src/tools/image/process-image.ts:125-130 filename: base + '-resize.png', duplicates '-2' before extension.
// - sharp equivalent here: kernel lanczos3, fit:'fill' to the computed target dims.
const dir = path.dirname(fileURLToPath(import.meta.url));
const inputsDir = path.join(dir, 'inputs');
const fitDir = path.join(dir, 'outputs-fit');
const exactDir = path.join(dir, 'outputs-exact');
const publicDir = path.resolve(dir, '../../public/examples/bulk-resize-images');
for (const d of [inputsDir, fitDir, exactDir, publicDir]) await mkdir(d, { recursive: true });

function rawImage(width, height, pixel) {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const o = (y * width + x) * 4;
    const [r, g, b, a] = pixel(x, y);
    data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = a;
  }
  return data;
}

// Deterministic fixtures: mixed aspect ratios + alpha
const specs = [
  {
    name: 'wide-landscape.png', width: 240, height: 120,
    pixel: (x, y) => (x >= 24 && x < 96 && y >= 30 && y < 90) ? [224, 49, 49, 255] : [36, 92, 168, 255],
  },
  {
    name: 'tall-portrait.png', width: 80, height: 160,
    pixel: (x, y) => (x >= 16 && x < 64 && y >= 48 && y < 112) ? [240, 140, 32, 255] : [48, 140, 84, 255],
  },
  {
    name: 'square-alpha.png', width: 120, height: 120,
    pixel: (x, y) => x < 60 ? [0, 0, 0, 0] : (y >= 84 ? [32, 160, 140, 255] : [128, 64, 192, 255]),
  },
];

function computeTarget(mode, w, h, fields) {
  // Mirror image-edits.ts:30-37 + 26-28 exactly
  if (mode === 'scale') {
    const f = fields.scale / 100;
    return [Math.max(1, Math.round(w * f)), Math.max(1, Math.round(h * f))];
  }
  const W = fields.width, H = fields.height;
  if (W !== undefined && H !== undefined && mode === 'exact') return [W, H];
  const s = Math.min(W === undefined ? Infinity : W / w, H === undefined ? Infinity : H / h);
  return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
}

async function resizeSharp(inputPath, outPath, tw, th) {
  const buf = await sharp(inputPath).resize({ width: tw, height: th, fit: 'fill', kernel: sharp.kernel.lanczos3 }).png().toBuffer();
  await writeFile(outPath, buf);
  const meta = await sharp(buf).metadata();
  return { width: meta.width, height: meta.height, bytes: buf.length, hasAlpha: meta.hasAlpha };
}

async function pixel(buf, x, y) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}

const results = [];
for (const s of specs) {
  const raw = rawImage(s.width, s.height, s.pixel);
  const inputBuf = await sharp(raw, { raw: { width: s.width, height: s.height, channels: 4 } }).png().toBuffer();
  const inputPath = path.join(inputsDir, s.name);
  await writeFile(inputPath, inputBuf);
  const meta = await sharp(inputBuf).metadata();

  const fitDims = computeTarget('fit', s.width, s.height, { width: 60, height: 60 });
  const exactDims = computeTarget('exact', s.width, s.height, { width: 60, height: 60 });
  const scale50Dims = computeTarget('scale', s.width, s.height, { scale: 50 });
  const fitOneWidth = computeTarget('exact', s.width, s.height, { width: 60 });

  const base = s.name.replace(/\.[^.]+$/, '');
  const fit = await resizeSharp(inputPath, path.join(fitDir, `${base}-resize.png`), ...fitDims);
  const exact = await resizeSharp(inputPath, path.join(exactDir, `${base}-resize.png`), ...exactDims);
  const scaleBuf = await sharp(inputPath).resize({ width: scale50Dims[0], height: scale50Dims[1], fit: 'fill', kernel: sharp.kernel.lanczos3 }).png().toBuffer();
  const scaleMeta = await sharp(scaleBuf).metadata();

  // Publish inputs + Fit outputs only (genuine probe output)
  await copyFile(inputPath, path.join(publicDir, s.name));
  await copyFile(path.join(fitDir, `${base}-resize.png`), path.join(publicDir, `${base}-resize.png`));

  results.push({
    input: s.name, inputWidth: meta.width, inputHeight: meta.height, inputBytes: inputBuf.length, inputFormat: meta.format, inputHasAlpha: meta.hasAlpha,
    fit60: { width: fit.width, height: fit.height, bytes: fit.bytes, filename: `${base}-resize.png` },
    exact60: { width: exact.width, height: exact.height, bytes: exact.bytes, filename: `${base}-resize.png` },
    scale50: { width: scaleMeta.width, height: scaleMeta.height, bytes: scaleBuf.length },
    exactWidthOnly60: { width: fitOneWidth[0], height: fitOneWidth[1] },
  });
  console.log(results.at(-1));
}

// Alpha checks on Fit output
const alphaFit = await readFile(path.join(fitDir, 'square-alpha-resize.png'));
console.log('square-alpha fit pixel (5,30) transparent-left:', await pixel(alphaFit, 5, 30));
console.log('square-alpha fit pixel (54,30) purple-right:', await pixel(alphaFit, 54, 30));
console.log('square-alpha fit pixel (54,54) teal-bottom:', await pixel(alphaFit, 54, 54));

await writeFile(path.join(dir, 'results.json'), JSON.stringify(results, null, 2) + '\n');
console.log('ZIP: none — process-image.ts returns per-file ToolResult[] (no zip step); names above are the per-file downloads');
