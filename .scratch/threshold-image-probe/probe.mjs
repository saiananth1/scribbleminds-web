// Probe for threshold-image (Binary Black & White Threshold).
// Mirrors src/tools/suite/images-workbench-suite.ts lines 306-341 and
// src/tools/suite/registry.ts lines 2221-2236 exactly:
//   cutoff = Math.max(0, Math.min(255, Math.round(num('threshold', 128))))
//   v = 0.299*R + 0.587*G + 0.114*B >= cutoff ? 255 : 0
//   R=G=B=v   (alpha channel untouched)
//   output PNG via canvas.toBlob('image/png'), filename `${stem}-threshold-image.png`
//   makeCanvas guard: width*height > 40,000,000 ->
//     'Image dimensions exceed the 40-megapixel browser canvas limit.'
//   no file -> 'Choose an image file first.'
// No Otsu / auto-threshold / inversion switch exists in that code path.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';

const repo = new URL('../../', import.meta.url).pathname;
const suite = readFileSync(`${repo}src/tools/suite/images-workbench-suite.ts`, 'utf8');
const registry = readFileSync(`${repo}src/tools/suite/registry.ts`, 'utf8');
console.log('CODE CHECKS');
console.log('  threshold branch present:', suite.includes("0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] >= cutoff ? 255 : 0"));
console.log('  cutoff clamp present:', suite.includes("Math.max(0, Math.min(255, Math.round(num('threshold', 128))))"));
console.log('  registry field:', /threshold.*initial: 128, min: 0, max: 255, step: 4/.test(registry));
console.log('  registry label:', registry.includes("threshold: { label: 'Luminance cutoff (0–255)' }"));
console.log('  no-file error present:', suite.includes("throw new Error('Choose an image file first.')"));
console.log('  40MP error present:', suite.includes("'Image dimensions exceed the 40-megapixel browser canvas limit.'"));
console.log('  otsu/dither/invert in threshold branch:', /otsu|dither/i.test(suite.split("slug === 'threshold-image'")[1]?.split('} else')[0] || ''));

// --- processor math, copied semantics ---
const clampCutoff = (raw) => {
  const num = Number.isFinite(Number(raw)) ? Number(raw) : 128;
  return Math.max(0, Math.min(255, Math.round(num)));
};
const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
function applyThreshold(rgba, rawCutoff) {
  const cutoff = clampCutoff(rawCutoff);
  const d = Uint8ClampedArray.from(rgba);
  for (let i = 0; i < d.length; i += 4) {
    const v = lum(d[i], d[i + 1], d[i + 2]) >= cutoff ? 255 : 0;
    d[i] = v; d[i + 1] = v; d[i + 2] = v;
    // d[i+3] untouched, exactly as in the processor
  }
  return { d, cutoff };
}
function countBand(d, w, y0, y1) {
  let black = 0, white = 0, other = 0;
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (d[i] === 0 && d[i+1] === 0 && d[i+2] === 0) black++;
    else if (d[i] === 255 && d[i+1] === 255 && d[i+2] === 255) white++;
    else other++;
  }
  return { black, white, other, total: black + white + other };
}

// --- fixture: 256 x 96, three 32-row gradient bands ---
// rows 0-31:  gray  R=G=B=x
// rows 32-63: red   R=x, G=B=0     (lum 0 .. 76.245)
// rows 64-95: green R=B=0, G=x     (lum 0 .. 149.685)
const W = 256, H = 96;
const raw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (y < 32) { raw[i] = x; raw[i+1] = x; raw[i+2] = x; }
    else if (y < 64) { raw[i] = x; raw[i+1] = 0; raw[i+2] = 0; }
    else { raw[i] = 0; raw[i+1] = x; raw[i+2] = 0; }
    raw[i+3] = 255;
  }
}
mkdirSync(`${repo}tests/fixtures/examples/threshold-image`, { recursive: true });
const fixturePath = `${repo}tests/fixtures/examples/threshold-image/gradient.png`;
const fixturePng = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
writeFileSync(fixturePath, fixturePng);
console.log('\nFIXTURE', fixturePath, fixturePng.length, 'bytes');
console.log('  metadata:', await sharp(fixturePng).metadata().then(m => ({ format: m.format, width: m.width, height: m.height, channels: m.channels })));

// read back losslessly and confirm identical raw
const back = await sharp(fixturePng).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
console.log('  round-trip raw identical:', back.data.equals(raw), back.info);

// --- thresholds ---
for (const c of [128, 0, 255, 76, 77, 200]) {
  const { d, cutoff } = applyThreshold(back.data, c);
  console.log(`\nCUTOFF raw=${c} clamped=${cutoff}`);
  console.log('  gray band :', countBand(d, W, 0, 32));
  console.log('  red band  :', countBand(d, W, 32, 64));
  console.log('  green band:', countBand(d, W, 64, 96));
  console.log('  TOTAL     :', countBand(d, W, 0, 96));
}

// boundary pixels at default 128
const at128 = applyThreshold(back.data, 128).d;
const px = (x, y) => { const i = (y * W + x) * 4; return [at128[i], at128[i+1], at128[i+2], at128[i+3]]; };
console.log('\nBOUNDARY PIXELS at 128 (output)');
console.log('  gray (127,0) src lum', lum(127,127,127), '->', px(127, 0));
console.log('  gray (128,0) src lum', lum(128,128,128), '->', px(128, 0));
console.log('  gray (255,0) src lum', lum(255,255,255), '->', px(255, 0));
console.log('  red  (255,32) src lum', lum(255,0,0), '->', px(255, 32));
console.log('  green(218,64) src lum', lum(0,218,0), '->', px(218, 64));
console.log('  green(219,64) src lum', lum(0,219,0), '->', px(219, 64));
console.log('  green(255,64) src lum', lum(0,255,0), '->', px(255, 64));

// pure-colour luminance examples (single-pixel math, same formula)
console.log('\nPURE COLOURS lum + class at 128:');
for (const [name, r, g, b] of [
  ['black',0,0,0],['white',255,255,255],['red',255,0,0],['green',0,255,0],['blue',0,0,255],
  ['yellow',255,255,0],['cyan',0,255,255],['magenta',255,0,255],
  ['gray 128',128,128,128],['gray 127',127,127,127],
]) {
  const L = lum(r,g,b);
  console.log(`  ${name.padEnd(9)} (${r},${g},${b}) lum=${L.toFixed(3)} -> ${L >= 128 ? 255 : 0}`);
}

// clamping / rounding of typed values
console.log('\nCLAMP/ROUND:', [128, 127.6, 128.4, -5, 999, 300].map(v => `${v}->${clampCutoff(v)}`).join(', '));

// alpha untouched proof on a synthetic pixel
{
  const src = Uint8ClampedArray.from([200, 10, 10, 0, 200, 10, 10, 128, 10, 10, 200, 255]);
  const { d } = applyThreshold(src, 128);
  console.log('\nALPHA untouched:', [...src], '->', [...d]);
}

// write the default-threshold output beside the probe for inspection (not served)
const out128 = await sharp(Buffer.from(at128), { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
writeFileSync(`${repo}.scratch/threshold-image-probe/gradient-threshold-128.png`, out128);
console.log('\ndefault-128 output png bytes:', out128.length);
console.log(JSON.stringify({ fixtureBytes: fixturePng.length, out128Bytes: out128.length }));
