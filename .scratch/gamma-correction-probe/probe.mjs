// Probe for gamma-correction (Gamma Correction).
// Mirrors src/tools/suite/images-extras.ts exactly (slug 'gamma-correction', lines 1006-1014):
//   if (!file) throw new Error('Choose an image first.');
//   const gamma = Math.max(0.1, Math.min(4, num('gamma', 1.4)));
//   const lut = new Uint8ClampedArray(256);
//   for (let i = 0; i < 256; i += 1) lut[i] = Math.round(255 * (i / 255) ** (1 / gamma));
//   return pixelOutput(file, (data) => {
//     for (let i = 0; i < data.length; i += 4) { data[i] = lut[data[i]]; data[i + 1] = lut[data[i + 1]]; data[i + 2] = lut[data[i + 2]]; }
//   }, `${stemOf(file)}-gamma.png`);
// num (line 296): const v = Number(values[k]); return Number.isFinite(v) ? v : fallback;
// pixelOutput (lines 59-72): createImageBitmap(file) no options, makeCanvas(bitmap.width, bitmap.height),
//   ctx.drawImage, getImageData, fn, putImageData, toBlob(canvas) default 'image/png',
//   meta `${filename} (${canvas.width} × ${canvas.height}).`
// makeCanvas (lines 7-15): width*height > 40_000_000 -> 'Image exceeds the 40-megapixel browser canvas limit.';
//   no 2d ctx -> 'Canvas 2D context is unavailable.'
// toBlob (line 19): reject 'Could not encode image.'
// Registry (src/tools/suite/registry.ts line 3857):
//   slug 'gamma-correction', title 'Gamma Correction', action 'Gamma Correction',
//   fields: file accept [.png .jpg .jpeg .webp .gif .avif .bmp .svg .tiff .heic .ico .tga],
//           { kind: 'number', id: 'gamma', initial: 1.4 }, liveRun false.
//   'gamma' is absent from FIELD_LABELS_JELLY, so jellyFieldCopy capitalises it -> label 'Gamma';
//   file label is the jelly default 'Choose file(s)'.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';

const repo = new URL('../../', import.meta.url).pathname;
const extras = readFileSync(`${repo}src/tools/suite/images-extras.ts`, 'utf8');
const registry = readFileSync(`${repo}src/tools/suite/registry.ts`, 'utf8');
console.log('CODE CHECKS');
console.log('  clamp line:', extras.includes("const gamma = Math.max(0.1, Math.min(4, num('gamma', 1.4)));"));
console.log('  LUT line:', extras.includes('lut[i] = Math.round(255 * (i / 255) ** (1 / gamma));'));
console.log('  lut type:', extras.includes('const lut = new Uint8ClampedArray(256);'));
console.log('  RGB-only loop:', extras.includes('data[i] = lut[data[i]]; data[i + 1] = lut[data[i + 1]]; data[i + 2] = lut[data[i + 2]];'));
console.log('  filename:', extras.includes("`${stemOf(file)}-gamma.png`"));
console.log('  no-file error:', extras.includes("throw new Error('Choose an image first.');"));
console.log('  40MP error (extras wording):', extras.includes("'Image exceeds the 40-megapixel browser canvas limit.'"));
console.log('  MAX_PIXELS:', extras.includes('const MAX_PIXELS = 40_000_000;'));
console.log('  canvas unavailable:', extras.includes("throw new Error('Canvas 2D context is unavailable.');"));
console.log('  encode error:', extras.includes("reject(new Error('Could not encode image.'))"));
console.log('  num fallback:', extras.includes('const v = Number(values[k]);') && extras.includes('return Number.isFinite(v) ? v : fallback;'));
console.log('  pixelOutput meta:', extras.includes('meta: `${filename} (${canvas.width} × ${canvas.height}).`'));
console.log('  pixelOutput bitmap no options:', extras.includes('const bitmap = await createImageBitmap(file);'));
console.log('  toBlob png default:', extras.includes("mime = 'image/png'"));
console.log('  stemOf:', extras.includes("f.name.replace(/\\.[^.]+$/, '') || 'image'"));
console.log('  registry gamma entry:', (() => { const s = registry.slice(registry.indexOf("slug: 'gamma-correction'")); return s.includes("initial: 1.4") && s.includes("action: 'Gamma Correction'") && s.includes("id: 'gamma'") && s.includes("kind: 'number'"); })());
console.log('  caps arithmetic: 6324^2 =', 6324 * 6324, ' 6325^2 =', 6325 * 6325, ' 6500^2 =', 6500 * 6500);

// --- processor math, copied semantics verbatim ---
function numLike(values, k, fallback = 0) {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
}
function applyGamma(rgba, rawGamma) {
  const gamma = Math.max(0.1, Math.min(4, numLike({ gamma: rawGamma }, 'gamma', 1.4)));
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i += 1) lut[i] = Math.round(255 * (i / 255) ** (1 / gamma));
  const d = Uint8ClampedArray.from(rgba);
  const floats = [];
  for (let i = 0; i < d.length; i += 4) {
    floats.push([255 * (d[i] / 255) ** (1 / gamma), 255 * (d[i + 1] / 255) ** (1 / gamma), 255 * (d[i + 2] / 255) ** (1 / gamma)]);
    d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]];
    // d[i+3] untouched, exactly as in the processor
  }
  return { d, gamma, lut, floats };
}

// --- fixture: 300 x 60, five opaque 60px blocks ---
const BLOCKS = [
  { name: 'black', rgb: [0, 0, 0] },
  { name: 'gray64', rgb: [64, 64, 64] },
  { name: 'gray128', rgb: [128, 128, 128] },
  { name: 'rust', rgb: [200, 120, 60] },
  { name: 'white', rgb: [255, 255, 255] },
];
const W = 300, H = 60;
const raw = Buffer.alloc(W * H * 4);
for (let b = 0; b < BLOCKS.length; b++) {
  for (let y = 0; y < H; y++) for (let x = b * 60; x < (b + 1) * 60; x++) {
    const i = (y * W + x) * 4;
    raw[i] = BLOCKS[b].rgb[0]; raw[i + 1] = BLOCKS[b].rgb[1]; raw[i + 2] = BLOCKS[b].rgb[2]; raw[i + 3] = 255;
  }
}
mkdirSync(`${repo}tests/fixtures/examples/gamma-correction`, { recursive: true });
mkdirSync(`${repo}.scratch/gamma-correction-probe`, { recursive: true });
const fixturePath = `${repo}tests/fixtures/examples/gamma-correction/swatches.png`;
const fixturePng = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
writeFileSync(fixturePath, fixturePng);
console.log('\nFIXTURE', fixturePath, fixturePng.length, 'bytes');
console.log('  metadata:', await sharp(fixturePng).metadata().then((m) => ({ format: m.format, width: m.width, height: m.height })));
const back = await sharp(fixturePng).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
console.log('  round-trip raw identical:', back.data.equals(raw));

const distToHalf = (v) => Math.abs(v - Math.floor(v) - 0.5);
function centreResults(label, rawGamma) {
  const { d, gamma, floats } = applyGamma(back.data, rawGamma);
  console.log(`\n${label}: rawGamma=${JSON.stringify(rawGamma)} clamped gamma=${gamma} exponent 1/gamma=${(1 / gamma).toFixed(6)}`);
  const out = {};
  BLOCKS.forEach((b, bi) => {
    const x = bi * 60 + 30, y = 30;
    const i = (y * W + x) * 4;
    const f = floats[i / 4];
    const mins = Math.min(distToHalf(f[0]), distToHalf(f[1]), distToHalf(f[2]));
    out[b.name] = [d[i], d[i + 1], d[i + 2], d[i + 3]];
    console.log(`  ${b.name.padEnd(8)} in rgb(${b.rgb.join(',')}) floats=(${f[0].toFixed(3)},${f[1].toFixed(3)},${f[2].toFixed(3)}) -> rgb(${d[i]},${d[i + 1]},${d[i + 2]}) minDistToHalf=${mins.toFixed(3)}`);
  });
  return out;
}
const atDefault = centreResults('DEFAULT (registry initial)', 1.4);
const atCustom22 = centreResults('CUSTOM 2.2', 2.2);
const atIdentity = centreResults('IDENTITY 1', 1);
const atHalf = centreResults('DARKENING 0.5', 0.5);
const atLowClamp = centreResults('LOW CLAMP BOUNDARY 0.1', 0.1);
const atHighClamp = centreResults('HIGH CLAMP BOUNDARY 4', 4);

// clamp + fallback equivalence (processor semantics, Number() coercion per num())
console.log('\nCLAMP / FALLBACK EQUIVALENCE (raw input -> clamped gamma)');
for (const rawGamma of [0, -2, 0.05, 1, 1.4, 2.2, 4, 10, '', 'abc', undefined, null, NaN]) {
  const { gamma, d } = applyGamma(Uint8ClampedArray.from([128, 128, 128, 255]), rawGamma);
  console.log(`  raw=${JSON.stringify(rawGamma)} -> gamma=${gamma}  128 -> ${d[0]}`);
}
console.log('  DIRECTION at gamma 2.2: input 128 ->', applyGamma(Uint8ClampedArray.from([128,128,128,255]), 2.2).d[0], '(LIGHTER than 128)');
console.log('  DIRECTION at gamma 0.5: input 128 ->', applyGamma(Uint8ClampedArray.from([128,128,128,255]), 0.5).d[0], '(DARKER than 128)');
console.log('  DIRECTION at gamma 1.4: input 128 ->', applyGamma(Uint8ClampedArray.from([128,128,128,255]), 1.4).d[0]);
{
  const id = applyGamma(back.data, 1);
  console.log('  gamma=1 identity on whole fixture raw:', Buffer.from(id.d).equals(back.data));
}

// alpha untouched on synthetic pixels (direct loop semantics)
{
  const src = Uint8ClampedArray.from([200, 120, 60, 0, 64, 64, 64, 128, 0, 0, 0, 255, 255, 255, 255, 7]);
  const { d } = applyGamma(src, 1.4);
  console.log('\nALPHA in loop (src alpha preserved in d[i+3]):', [...src], '->', [...d]);
}

// spot LUT values for hand arithmetic in landing
for (const g of [1.4, 2.2, 0.5]) {
  const { lut } = applyGamma(Uint8ClampedArray.from([0,0,0,255]), g);
  console.log(`LUT gamma=${g}: 0->${lut[0]} 64->${lut[64]} 128->${lut[128]} 200->${lut[200]} 120->${lut[120]} 60->${lut[60]} 255->${lut[255]}`);
}

for (const [label, g] of [['default', 1.4], ['custom-2.2', 2.2]]) {
  const { d } = applyGamma(back.data, g);
  const buf = await sharp(Buffer.from(d), { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
  writeFileSync(`${repo}.scratch/gamma-correction-probe/swatches-gamma-${label}.png`, buf);
  console.log(`output ${label} png bytes:`, buf.length);
}
console.log('\nJSON', JSON.stringify({ fixtureBytes: fixturePng.length, atDefault, atCustom22, atIdentity, atHalf, atLowClamp, atHighClamp }));
