// Probe for duotone-generator (Duotone Image Filter).
// Mirrors src/tools/suite/images-workbench-suite.ts exactly:
//   parseHexRgb(hex): /^#?([0-9a-f]{6})$/i, else [34, 81, 255]   (lines 127-131)
//   dark  = parseHexRgb(String(values.darkColor  || '#051c2c'))   (line 312)
//   light = parseHexRgb(String(values.lightColor || '#00a9f4'))   (line 313)
//   lum = (0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2]) / 255        (line 315)
//   d[i]   = Math.round(r1 + (r2 - r1) * lum)                     (lines 316-318)
//   d[i+3] NOT written (alpha untouched)
//   makeCanvas caps width*height at 40,000,000, else
//     'Image dimensions exceed the 40-megapixel browser canvas limit.' (line 14)
//   no file -> 'Choose an image file first.' (line 252)
//   bitmap = createImageBitmap(file) with no options (line 268)
//   output PNG, filename `${stem}-duotone-generator.png`,
//     meta `Processed ${canvas.width} × ${canvas.height} image.` (lines 337-339)
// Registry (src/tools/suite/registry.ts lines 2188-2204):
//   file accept ['image/*'] label 'Choose image';
//   darkColor  color initial '#051c2c' label 'Shadow color';
//   lightColor color initial '#00a9f4' label 'Highlight color';
//   action 'Apply Duotone'. No intensity/strength/mid colour field.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';

const repo = new URL('../../', import.meta.url).pathname;
const suite = readFileSync(`${repo}src/tools/suite/images-workbench-suite.ts`, 'utf8');
const registry = readFileSync(`${repo}src/tools/suite/registry.ts`, 'utf8');
const extras = readFileSync(`${repo}src/tools/suite/images-extras.ts`, 'utf8');
console.log('CODE CHECKS');
console.log('  duotone branch formula:', suite.includes('const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;'));
console.log('  interp lines:', suite.includes("d[i] = Math.round(r1 + (r2 - r1) * lum);") && suite.includes("d[i + 1] = Math.round(g1 + (g2 - g1) * lum);") && suite.includes("d[i + 2] = Math.round(b1 + (b2 - b1) * lum);"));
console.log('  dark default line:', suite.includes("parseHexRgb(String(values.darkColor || '#051c2c'))"));
console.log('  light default line:', suite.includes("parseHexRgb(String(values.lightColor || '#00a9f4'))"));
console.log('  parseHexRgb fallback [34,81,255]:', suite.includes('return [34, 81, 255];'));
console.log('  no-file error:', suite.includes("throw new Error('Choose an image file first.')"));
console.log('  40MP error (workbench wording):', suite.includes("'Image dimensions exceed the 40-megapixel browser canvas limit.'"));
console.log('  canvas unavailable:', suite.includes("throw new Error('Canvas 2D context is unavailable.');"));
console.log('  encode error:', suite.includes("reject(new Error('Could not encode image.'))"));
console.log('  createImageBitmap(file) no options:', suite.includes('const bitmap = await createImageBitmap(file);'));
console.log('  meta:', suite.includes('`Processed ${canvas.width} × ${canvas.height} image.`'));
console.log('  filename template:', suite.includes("`${stem}-${slug}.png`"));
console.log('  registry dark:', /darkColor.*initial: '#051c2c'/.test(registry), ' light:', /lightColor.*initial: '#00a9f4'/.test(registry));
console.log('  registry labels:', registry.includes("darkColor: { label: 'Shadow color' }") && registry.includes("lightColor: { label: 'Highlight color' }"));
console.log('  registry action:', (() => { const s = registry.slice(registry.indexOf("slug: 'duotone-generator'"), registry.indexOf("slug: 'duotone-generator'") + 700); return s.includes("action: 'Apply Duotone'") && s.includes("accept: ['image/*']"); })());
console.log('  slug handled in extras? (expect false):', extras.includes("slug === 'duotone-generator'"));
console.log('  caps arithmetic: 6324^2 =', 6324 * 6324, ' 6325^2 =', 6325 * 6325, ' 6500^2 =', 6500 * 6500);

// --- processor math, copied semantics verbatim ---
function parseHexRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [34, 81, 255];
  return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
}
function applyDuotone(rgba, darkHex, lightHex) {
  const [r1, g1, b1] = parseHexRgb(String(darkHex || '#051c2c'));
  const [r2, g2, b2] = parseHexRgb(String(lightHex || '#00a9f4'));
  const d = Uint8ClampedArray.from(rgba);
  const floats = [];
  for (let i = 0; i < d.length; i += 4) {
    const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    const fr = r1 + (r2 - r1) * lum, fg = g1 + (g2 - g1) * lum, fb = b1 + (b2 - b1) * lum;
    floats.push([fr, fg, fb, lum]);
    d[i] = Math.round(fr);
    d[i + 1] = Math.round(fg);
    d[i + 2] = Math.round(fb);
    // d[i+3] untouched, exactly as in the processor
  }
  return { d, floats, dark: [r1, g1, b1], light: [r2, g2, b2] };
}

// --- fixture: 420 x 60, seven opaque 60px blocks ---
const BLOCKS = [
  { name: 'black', rgb: [0, 0, 0] },
  { name: 'red', rgb: [255, 0, 0] },
  { name: 'green', rgb: [0, 255, 0] },
  { name: 'blue', rgb: [0, 0, 255] },
  { name: 'gray128', rgb: [128, 128, 128] },
  { name: 'rust', rgb: [200, 120, 60] },
  { name: 'white', rgb: [255, 255, 255] },
];
const W = 420, H = 60;
const raw = Buffer.alloc(W * H * 4);
for (let b = 0; b < BLOCKS.length; b++) {
  for (let y = 0; y < H; y++) for (let x = b * 60; x < (b + 1) * 60; x++) {
    const i = (y * W + x) * 4;
    raw[i] = BLOCKS[b].rgb[0]; raw[i + 1] = BLOCKS[b].rgb[1]; raw[i + 2] = BLOCKS[b].rgb[2]; raw[i + 3] = 255;
  }
}
mkdirSync(`${repo}tests/fixtures/examples/duotone-generator`, { recursive: true });
const fixturePath = `${repo}tests/fixtures/examples/duotone-generator/swatches.png`;
const fixturePng = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
writeFileSync(fixturePath, fixturePng);
console.log('\nFIXTURE', fixturePath, fixturePng.length, 'bytes');
console.log('  metadata:', await sharp(fixturePng).metadata().then((m) => ({ format: m.format, width: m.width, height: m.height })));
const back = await sharp(fixturePng).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
console.log('  round-trip raw identical:', back.data.equals(raw));

const distToHalf = (v) => Math.abs(v - Math.floor(v) - 0.5);
function centreResults(label, darkHex, lightHex) {
  const { d, floats, dark, light } = applyDuotone(back.data, darkHex, lightHex);
  console.log(`\n${label}: dark=${darkHex} rgb(${dark})  light=${lightHex} rgb(${light})`);
  const out = {};
  BLOCKS.forEach((b, bi) => {
    const x = bi * 60 + 30, y = 30;
    const i = (y * W + x) * 4;
    const f = floats[i / 4];
    const mins = Math.min(distToHalf(f[0]), distToHalf(f[1]), distToHalf(f[2]));
    out[b.name] = [d[i], d[i + 1], d[i + 2], d[i + 3]];
    console.log(`  ${b.name.padEnd(8)} in rgb(${b.rgb.join(',')}) lum=${f[3].toFixed(6)} floats=(${f[0].toFixed(3)},${f[1].toFixed(3)},${f[2].toFixed(3)}) -> rgb(${d[i]},${d[i + 1]},${d[i + 2]}) minDistToHalf=${mins.toFixed(3)}`);
  });
  return out;
}
const atDefault = centreResults('DEFAULTS', '#051c2c', '#00a9f4');
const atCustom = centreResults('CUSTOM', '#1b1035', '#ffb347');
const atSwapped = centreResults('SWAPPED (shadow=light default, highlight=dark default)', '#00a9f4', '#051c2c');
const atSame = centreResults('IDENTICAL endpoints', '#123456', '#123456');

// parseHexRgb fallbacks
console.log('\nPARSE FALLBACKS');
console.log('  parseHexRgb("#051c2c") =', parseHexRgb('#051c2c'));
console.log('  parseHexRgb("#00a9f4") =', parseHexRgb('#00a9f4'));
console.log('  parseHexRgb("red") invalid non-empty =', parseHexRgb('red'), '(processor: empty string never reaches parseHexRgb, it falls back to the per-field default first)');
console.log('  parseHexRgb("#12345") 5-digit =', parseHexRgb('#12345'));
console.log('  weights sum 0.299+0.587+0.114 =', 0.299 + 0.587 + 0.114, ' grey255 lum =', (0.299 * 255 + 0.587 * 255 + 0.114 * 255) / 255);

// alpha untouched on synthetic pixels (direct loop semantics, not canvas premultiplication)
{
  const src = Uint8ClampedArray.from([200, 120, 60, 0, 200, 120, 60, 128, 0, 0, 0, 255]);
  const { d } = applyDuotone(src, '#051c2c', '#00a9f4');
  console.log('\nALPHA in loop (src alpha preserved in d[i+3]):', [...src], '->', [...d]);
}

// write inspected outputs beside the probe (not served)
for (const [label, dark, light] of [['default', '#051c2c', '#00a9f4'], ['custom', '#1b1035', '#ffb347']]) {
  const { d } = applyDuotone(back.data, dark, light);
  const buf = await sharp(Buffer.from(d), { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
  writeFileSync(`${repo}.scratch/duotone-generator-probe/swatches-duotone-${label}.png`, buf);
  console.log(`output ${label} png bytes:`, buf.length);
}
console.log('\nJSON', JSON.stringify({ fixtureBytes: fixturePng.length, atDefault, atCustom, atSwapped, atSame }));
