// Probe for colorize-image.
// Processor (src/tools/suite/images-extras.ts, slug 'colorize-image'):
//   ctx.drawImage(bitmap,0,0);
//   ctx.globalCompositeOperation = 'color';
//   ctx.globalAlpha = strength; // strength = clamp(num('strength',45),0,100)/100
//   ctx.fillStyle = tint;       // String(values.color || '#2251ff')
//   ctx.fillRect(0,0,canvas.width,canvas.height);
// There is no per-pixel JS loop: the transform is Canvas2D's 'color' blend mode.
// W3C Compositing & Blending Level 1 defines that blend (non-separable):
//   B(Cb,Cs) = SetLum(Cs, Lum(Cb))
//   Lum(C) = 0.3*R + 0.59*G + 0.11*B            (normalized 0..1)
//   SetLum(C,l): add (l-Lum(C)) to every channel, then ClipColor
//   ClipColor(C): L=Lum(C); n=min; x=max
//     if n<0: C = L + (C-L)*L/(L-n)
//     if x>1: C = L + (C-L)*(1-L)/(x-L)
// Compositing (source-over, opaque backdrop alpha_b=1):
//   blend step collapses to B (alpha_b=1), then
//   Co = alpha_s * B + (1-alpha_s) * Cb,  alpha_s = strength
// This probe applies exactly that formula to known pixels via sharp raw buffers,
// converts final floats through a Uint8ClampedArray (ties-to-even, as JS does),
// and also reports the distance of each pre-rounding value to a .5 boundary
// (a proxy for how risky that value is if a browser's 8-bit blender differs).
import sharp from 'sharp';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BLOCKS = [
  { name: 'red',   rgb: [255, 0, 0] },
  { name: 'green', rgb: [0, 255, 0] },
  { name: 'blue',  rgb: [0, 0, 255] },
  { name: 'gray',  rgb: [128, 128, 128] },
  { name: 'black', rgb: [0, 0, 0] },
  { name: 'white', rgb: [255, 255, 255] },
];
const BLOCK = 60, W = BLOCK * BLOCKS.length, H = 60;

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16)];
}
const lum255 = ([r,g,b]) => 0.3*r + 0.59*g + 0.11*b; // on 0..255 scale, linear
function clipColor255([r,g,b]) {
  const L = lum255([r,g,b]), n = Math.min(r,g,b), x = Math.max(r,g,b);
  let c = [r,g,b];
  if (n < 0) c = c.map(v => L + ((v - L) * L) / (L - n));
  // note: after first clip recompute? spec pseudocode checks x on the (possibly updated) C;
  // in practice at most one branch fires for SetLum outputs. Mirror spec order with fresh values:
  const L2 = lum255(c), x2 = Math.max(...c);
  if (x2 > 255) c = c.map(v => L2 + ((v - L2) * (255 - L2)) / (x2 - L2));
  return c;
}
function setLum255(cs255, l255) {
  const d = l255 - lum255(cs255);
  return clipColor255(cs255.map(v => v + d));
}
function colorizePixel(backdrop255, tint255, strengthPct) {
  const a = Math.max(0, Math.min(100, strengthPct)) / 100;
  const blended = setLum255(tint255, lum255(backdrop255)); // B(Cb,Cs), 0..255 floats
  const outFloat = backdrop255.map((v,i) => a * blended[i] + (1 - a) * v);
  const rounded = [...new Uint8ClampedArray(outFloat.map(v => Math.round(v * 0) + v))];
  // Uint8ClampedArray conversion is what JS does on assignment; use it directly:
  const u = new Uint8ClampedArray(3); outFloat.forEach((v,i)=>{ u[i]=v; });
  return { blended, outFloat, out: [...u], alpha: a };
}

// --- fixture via sharp raw buffer ---
async function makeFixture() {
  const raw = Buffer.alloc(W * H * 4);
  BLOCKS.forEach((b, bi) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < BLOCK; x++) {
      const o = ((y * W) + bi * BLOCK + x) * 4;
      raw[o] = b.rgb[0]; raw[o+1] = b.rgb[1]; raw[o+2] = b.rgb[2]; raw[o+3] = 255;
    }
  });
  return sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
}

// Default run, plus the worked-example alternate. The alternate was picked from
// search.mjs (a sweep over tint/strength): at Strength 100 the output is exactly
// SetLum(tint, Lum(input)) for opaque pixels, #00ff33 tints gray visibly green,
// and every pre-rounding channel sits >= 0.33 away from a .5 boundary (the
// default's worst channel is only 0.043 away), which is the safest exact-pixel
// replay available against a browser's own 8-bit canvas blender.
const CANDIDATES = [
  { label: 'default #2251ff @45', tint: '#2251ff', strength: 45 },
  { label: 'worked example #00ff33 @100', tint: '#00ff33', strength: 100 },
];

const fixture = await makeFixture();
const outDir = fileURLToPath(new URL('../../tests/fixtures/examples/colorize-image/', import.meta.url));
mkdirSync(outDir, { recursive: true });
writeFileSync(outDir + 'swatches.png', fixture);

console.log(`fixture ${W}x${H} bytes=${fixture.length}`);
// Read the fixture back through sharp to confirm the PNG centres are the intended inputs.
{
  const { data, info } = await sharp(fixture).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  BLOCKS.forEach((b, bi) => {
    const x = bi * BLOCK + 30, y = 30;
    const o = (y * info.width + x) * 4;
    console.log(`fixture centre ${b.name} (${x},${y}) = [${[...data.subarray(o, o+4)].join(', ')}] expected [${b.rgb.join(', ')}, 255]`);
  });
}
for (const cand of CANDIDATES) {
  const tint = hexToRgb(cand.tint);
  console.log(`\n== ${cand.label} tint=${tint} lumTint=${lum255(tint).toFixed(4)} ==`);
  let minDist = 1e9, worst = '';
  for (const b of BLOCKS) {
    const r = colorizePixel(b.rgb, tint, cand.strength);
    const dists = r.outFloat.map(v => Math.abs((v - Math.floor(v)) - 0.5));
    const md = Math.min(...dists);
    if (md < minDist) { minDist = md; worst = `${b.name} floats=${r.outFloat.map(v=>v.toFixed(4)).join(',')}`; }
    console.log(`${b.name.padEnd(6)} in=${b.rgb} lumCb=${lum255(b.rgb).toFixed(2)} B=[${r.blended.map(v=>v.toFixed(3)).join(', ')}] outFloat=[${r.outFloat.map(v=>v.toFixed(4)).join(', ')}] out=[${r.out.join(', ')}] alpha=255`);
  }
  console.log(`min distance to .5 boundary: ${minDist.toFixed(4)} (${worst})`);
}
