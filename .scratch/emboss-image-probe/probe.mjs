// Probe for emboss-image (Emboss Image).
// Mirrors src/tools/suite/images-extras.ts exactly:
//   emboss branch (line 940-943):
//     if (!file) throw new Error('Choose an image first.');
//     return pixelOutput(file, (data, w, h) => convolve(data, w, h,
//       [-2, -1, 0, -1, 1, 1, 0, 1, 2], 1, 128), `${stemOf(file)}-emboss.png`);
//   convolve (lines 85-109): src copy; per pixel, per RGB channel sum over the
//     3x3 neighbourhood with kw = kernel[(ky+1)*3 + (kx+1)], neighbour coords
//     clamped to the image edges (px = min(w-1, max(0, x+kx)), likewise py);
//     stores data[o] = r/divisor + offset (etc.); alpha byte never written;
//     divisor = 1, offset = 128 for emboss. Stores go into a
//     Uint8ClampedArray, which clamps to 0..255 (and rounds; every sum here is
//     an integer, so no rounding ambiguity arises).
//   pixelOutput (lines 59-72): bitmap = await createImageBitmap(file) with NO
//     options object; canvas from bitmap size via makeCanvas; draw, getImageData,
//     fn, putImageData, toBlob(canvas) (default 'image/png');
//     meta `${filename} (${canvas.width} x ${canvas.height}).`
//   makeCanvas (lines 7-15): MAX_PIXELS = 40_000_000 (line 4); over-cap throws
//     'Image exceeds the 40-megapixel browser canvas limit.';
//     missing 2d context throws 'Canvas 2D context is unavailable.'
//   toBlob (lines 17-21): encode failure rejects 'Could not encode image.'
//   processImagesExtras (line 300): const file = files[0]; (first file only)
//   stemOf (line 301): f.name.replace(/\.[^.]+$/, '') || 'image'
// Registry (src/tools/suite/registry.ts line 3849):
//   makeJellyTool({ slug: 'emboss-image', category: 'image', suite: 'images',
//     title: 'Emboss Image', description: 'Emboss Effect — Raised relief look.',
//     action: 'Emboss Image',
//     fields: [{ kind: 'file', id: 'file', accept: ['.png','.jpg','.jpeg',
//       '.webp','.gif','.avif','.bmp','.svg','.tiff','.heic','.ico','.tga'] }],
//     liveRun: false })
//   No strength/angle/colour field exists. FIELD_LABELS_JELLY file label =
//   'Choose file(s)' (line 68).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';

const repo = new URL('../../', import.meta.url).pathname;
const extras = readFileSync(`${repo}src/tools/suite/images-extras.ts`, 'utf8');
const registry = readFileSync(`${repo}src/tools/suite/registry.ts`, 'utf8');
console.log('CODE CHECKS');
console.log('  emboss branch guard:', extras.includes("if (slug === 'emboss-image') {") && extras.includes("if (!file) throw new Error('Choose an image first.');"));
console.log('  emboss convolve call:', extras.includes('convolve(data, w, h, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 1, 128)'));
console.log('  emboss filename:', extras.includes("`${stemOf(file)}-emboss.png`"));
console.log('  convolve clamp px:', extras.includes('const px = Math.min(width - 1, Math.max(0, x + kx));'));
console.log('  convolve clamp py:', extras.includes('const py = Math.min(height - 1, Math.max(0, y + ky));'));
console.log('  convolve kw index:', extras.includes('const kw = kernel[(ky + 1) * 3 + (kx + 1)];'));
console.log('  convolve writes r/divisor+offset:', extras.includes('data[o] = r / divisor + offset;') && extras.includes('data[o + 1] = g / divisor + offset;') && extras.includes('data[o + 2] = b / divisor + offset;'));
console.log('  convolve src copy (reads originals):', extras.includes('const src = new Uint8ClampedArray(data);'));
console.log('  pixelOutput createImageBitmap(file) no options:', extras.includes('const bitmap = await createImageBitmap(file);'));
console.log('  pixelOutput meta:', extras.includes('return { meta: `${filename} (${canvas.width} × ${canvas.height}).`, downloads: [{ filename, blob, previewKind: \'img\' }] };'));
console.log('  makeCanvas cap error:', extras.includes("throw new Error('Image exceeds the 40-megapixel browser canvas limit.');"));
console.log('  MAX_PIXELS:', extras.includes('const MAX_PIXELS = 40_000_000;'));
console.log('  canvas unavailable:', extras.includes("throw new Error('Canvas 2D context is unavailable.');"));
console.log('  encode error:', extras.includes("reject(new Error('Could not encode image.'))"));
console.log('  toBlob default png:', extras.includes("function toBlob(canvas: HTMLCanvasElement, mime = 'image/png', quality = 0.92)"));
console.log('  file = files[0]:', extras.includes('const file = files[0];'));
const regLine = registry.split('\n').find((l) => l.includes("slug: 'emboss-image'")) ?? '';
console.log('  registry title/action/liveRun:', regLine.includes("title: 'Emboss Image'") && regLine.includes("action: 'Emboss Image'") && regLine.includes('liveRun: false'));
console.log('  registry only field is file:', regLine.includes("fields: [{ kind: 'file', id: 'file'") && !regLine.includes("'strength'") && !regLine.includes("'angle'"));
console.log('  registry accept list:', ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.bmp', '.svg', '.tiff', '.heic', '.ico', '.tga'].every((e) => regLine.includes(`"${e}"`)));
console.log('  FIELD_LABELS_JELLY file:', registry.includes("file: 'Choose file(s)'"));
const workbenchSuite = readFileSync(`${repo}src/tools/suite/images-workbench-suite.ts`, 'utf8');
console.log('  no emboss-image branch in images-workbench-suite (expect false):', workbenchSuite.includes("slug === 'emboss-image'"));
console.log('  caps arithmetic: 6324^2 =', 6324 * 6324, ' 6325^2 =', 6325 * 6325, ' 6500^2 =', 6500 * 6500);

// --- processor math, copied semantics verbatim ---
const KERNEL = [-2, -1, 0, -1, 1, 1, 0, 1, 2];
function convolve(data, width, height, kernel, divisor = 1, offset = 0) {
  const src = new Uint8ClampedArray(data);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let ky = -1; ky <= 1; ky += 1) {
        for (let kx = -1; kx <= 1; kx += 1) {
          const px = Math.min(width - 1, Math.max(0, x + kx));
          const py = Math.min(height - 1, Math.max(0, y + ky));
          const idx = (py * width + px) * 4;
          const kw = kernel[(ky + 1) * 3 + (kx + 1)];
          r += src[idx] * kw;
          g += src[idx + 1] * kw;
          b += src[idx + 2] * kw;
        }
      }
      const o = (y * width + x) * 4;
      data[o] = r / divisor + offset;
      data[o + 1] = g / divisor + offset;
      data[o + 2] = b / divisor + offset;
    }
  }
}
const clamp255 = (v) => Math.max(0, Math.min(255, v));
console.log('\nKERNEL SUMS');
console.log('  total =', KERNEL.reduce((a, b) => a + b, 0));
console.log('  row sums (top/mid/bottom) =', [-3, 1, 3].join(', '), '| col sums (left/centre/right) =', [-3, 1, 3].join(', '));
const Mx = KERNEL.reduce((s, kw, i) => s + kw * ((i % 3) - 1), 0);
const My = KERNEL.reduce((s, kw, i) => s + kw * (Math.floor(i / 3) - 1), 0);
console.log('  gradient moments Mx = sum(kw*kx) =', Mx, ' My = sum(kw*ky) =', My, ' => linear field out = v + 6a + 6b + 128 (before clamp)');

console.log('\nFLAT SWEEP (single-channel value v, flat neighbourhood -> v*1 + 128 clamped)');
for (const v of [0, 60, 100, 127, 128, 200, 255]) {
  console.log(`  v=${v} -> ${clamp255(v + 128)}`);
}
console.log('  flat rust rgb(200,120,60) ->', [200, 120, 60].map((v) => clamp255(v + 128)).join(','));
console.log('  flat blue rgb(0,0,255) ->', [0, 0, 255].map((v) => clamp255(v + 128)).join(','));

// --- fixture: 48 x 24, four 12px columns x two 12px rows ---
// Top row (y 0..11): flat black | flat gray100 | flat rust(200,120,60) | flat blue(0,0,255)
// Bottom row (y 12..23):
//   B1 vertical step: x 0..5 black(0), x 6..11 gray30
//   B2 horizontal ramp: v = 4 + 4*(x-12)        (a=4 per px rightward)
//   B3 vertical ramp:   v = 8 + 8*(y-12)        (b=8 per px downward)
//   B4 diagonal ramp:   v = 6 + 3*(x-36) + 5*(y-12)  (a=3, b=5)
const W = 48, H = 24;
function fixturePixel(x, y) {
  const col = Math.floor(x / 12);
  const lx = x - col * 12;
  if (y < 12) {
    if (col === 0) return [0, 0, 0, 255];
    if (col === 1) return [100, 100, 100, 255];
    if (col === 2) return [200, 120, 60, 255];
    return [0, 0, 255, 255];
  }
  const ly = y - 12;
  if (col === 0) { const v = lx < 6 ? 0 : 30; return [v, v, v, 255]; }
  if (col === 1) { const v = 4 + 4 * lx; return [v, v, v, 255]; }
  if (col === 2) { const v = 8 + 8 * ly; return [v, v, v, 255]; }
  const v = 6 + 3 * lx + 5 * ly; return [v, v, v, 255];
}
const raw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = (y * W + x) * 4;
  const [r, g, b, a] = fixturePixel(x, y);
  raw[i] = r; raw[i + 1] = g; raw[i + 2] = b; raw[i + 3] = a;
}
mkdirSync(`${repo}tests/fixtures/examples/emboss-image`, { recursive: true });
const fixturePath = `${repo}tests/fixtures/examples/emboss-image/pattern.png`;
const fixturePng = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
writeFileSync(fixturePath, fixturePng);
console.log('\nFIXTURE', fixturePath, fixturePng.length, 'bytes');
console.log('  metadata:', await sharp(fixturePng).metadata().then((m) => ({ format: m.format, width: m.width, height: m.height })));
const back = await sharp(fixturePng).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
console.log('  round-trip raw identical:', back.data.equals(raw));

const out = Uint8ClampedArray.from(back.data);
convolve(out, W, H, KERNEL, 1, 128);
const px = (data, x, y) => { const i = (y * W + x) * 4; return [data[i], data[i + 1], data[i + 2], data[i + 3]]; };
console.log('\nQUOTED PIXELS (input -> output), hand-formula cross-checks:');
const rows = [
  // [label, x, y, expected]
  ['T1 flat black centre', 6, 6, [128, 128, 128, 255]],
  ['T2 flat gray100 centre', 18, 6, [228, 228, 228, 255]],
  ['T3 flat rust centre', 30, 6, [255, 248, 188, 255]],
  ['T4 flat blue centre', 42, 6, [128, 128, 255, 255]],
  ['B1 step black interior', 2, 18, [128, 128, 128, 255]],
  ['B1 step last black col', 5, 18, [218, 218, 218, 255]],
  ['B1 step first gray30 col', 6, 18, [248, 248, 248, 255]],
  ['B1 step gray30 interior', 9, 18, [158, 158, 158, 255]],
  ['B2 h-ramp centre (in 28)', 18, 18, [180, 180, 180, 255]],
  ['B3 v-ramp centre (in 56)', 30, 18, [232, 232, 232, 255]],
  ['B4 d-ramp centre (in 54)', 42, 18, [230, 230, 230, 255]],
  ['corner (0,0)', 0, 0, [128, 128, 128, 255]],
  ['corner (47,0)', 47, 0, [128, 128, 255, 255]],
  ['corner (0,23)', 0, 23, [128, 128, 128, 255]],
  ['corner (47,23)', 47, 23, [246, 246, 246, 255]],
  ['bottom edge (30,23)', 30, 23, [248, 248, 248, 255]],
];
let allOk = true;
for (const [label, x, y, expected] of rows) {
  const got = px(out, x, y);
  const ok = JSON.stringify(got) === JSON.stringify(expected);
  allOk &&= ok;
  console.log(`  ${ok ? 'OK ' : 'FAIL'} ${label.padEnd(26)} in rgb(${fixturePixel(x, y).slice(0, 3).join(',')}) -> [${got.join(',')}]${ok ? '' : ` expected [${expected.join(',')}]`}`);
}
console.log('  ALL MATCH:', allOk);
// Alpha sweep: every output alpha must equal input alpha (255 for fixture).
let alphaOk = true;
for (let i = 3; i < out.length; i += 4) if (out[i] !== back.data[i]) alphaOk = false;
console.log('  alpha preserved over whole fixture:', alphaOk);

// Hand arithmetic for landing: B2 centre (18,18), neighbourhood values
console.log('\nHAND ARITHMETIC B2 centre (18,18):');
const nb = [];
for (let y = 17; y <= 19; y++) { const row = [17, 18, 19].map((x) => fixturePixel(x, y)[0]); nb.push(row); console.log(`  y=${y}: ${row.join(' ')}`); }
const rowSums = nb.map((row, ry) => row.reduce((s, v, rx) => s + v * KERNEL[ry * 3 + rx], 0));
console.log(`  weighted row sums: ${rowSums[0]} + ${rowSums[1]} + ${rowSums[2]} = ${rowSums.reduce((a, b) => a + b, 0)}; +128 = ${rowSums.reduce((a, b) => a + b, 0) + 128}`);
console.log('STEP B1 at y=18: x=5 -> right col 30*(0+1+2)=90, +128 = 218; x=6 -> centre 30*1 + right 30*3 = 120, +128 = 248 (probe above agrees)');
console.log('BORDER corner (47,23) diagonal ramp: clamped neighbourhood sums -261 + 97 + 282 = 118, +128 = 246; interior formula would give 94+18+30+128=270 -> clamp 255');

// Alpha + 1x1 demos (Node mirror only; browser fixture is opaque)
console.log('\nALPHA DEMO (3x3, alpha 37 everywhere, flat rgb(50,150,250)):');
{
  const d = new Uint8ClampedArray(3 * 3 * 4);
  for (let i = 0; i < 9; i++) { d[i * 4] = 50; d[i * 4 + 1] = 150; d[i * 4 + 2] = 250; d[i * 4 + 3] = 37; }
  convolve(d, 3, 3, KERNEL, 1, 128);
  console.log('  centre ->', [d[16], d[17], d[18], d[19]].join(','), '(expect 178,255,255,37: R 50+128, G/B clamp, alpha untouched)');
}
console.log('1x1 DEMO single pixel rgb(255,0,0) alpha 128:');
{
  const d = new Uint8ClampedArray([255, 0, 0, 128]);
  convolve(d, 1, 1, KERNEL, 1, 128);
  console.log('  ->', [...d].join(','), '(every neighbour clamps to the sole pixel: v*1+128 per channel, alpha untouched)');
}
console.log('\nEQUIVALENCE: node mirror transcribes convolve() verbatim (same kernel indexing, edge clamp, divisor/offset, Uint8ClampedArray store). All sums are integers, so Node and browser stores coincide exactly; the Playwright spec replays the fixture through the real controls and asserts these pixels in the browser.');
