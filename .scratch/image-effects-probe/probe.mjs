// Probe for image-effects landing guide.
// Ports the REAL per-effect math verbatim from
// src/tools/suite/images-extras.ts:1139-1220 (image-effects branch),
// helpers at :59-72 (pixelOutput), :39-55 (singleOutput), :85-109 (convolve),
// :123-127 (hexToRgb), registry at src/tools/suite/registry.ts:3848.
// Assignment into a Uint8ClampedArray reproduces browser storage (clamp, ties-to-even).
// blur/hue use ctx.filter (engine-implemented, WebKit ignores it) and grain uses
// Math.random, so those are NOT replicated pixel-for-pixel here; only their
// clamps/defaults/engine facts are recorded. Vignette is a radial gradient:
// only its centre (transparent stop) is claimed exactly. Emboss is replicated
// verbatim via convolve on a flat tile (interior of a flat field).
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// --- verbatim helpers -------------------------------------------------------
function hexToRgb(hex) {
  const s = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(s)) return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  return [5, 28, 44];
}

function convolve(data, width, height, kernel, divisor = 1, offset = 0) {
  const src = new Uint8ClampedArray(data);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let r = 0; let g = 0; let b = 0;
      for (let ky = -1; ky <= 1; ky += 1) {
        for (let kx = -1; kx <= 1; kx += 1) {
          const px = Math.min(width - 1, Math.max(0, x + kx));
          const py = Math.min(height - 1, Math.max(0, y + ky));
          const idx = (py * width + px) * 4;
          const kw = kernel[(ky + 1) * 3 + (kx + 1)];
          r += src[idx] * kw; g += src[idx + 1] * kw; b += src[idx + 2] * kw;
        }
      }
      const o = (y * width + x) * 4;
      data[o] = r / divisor + offset;
      data[o + 1] = g / divisor + offset;
      data[o + 2] = b / divisor + offset;
    }
  }
}

// --- registry defaults (registry.ts:3848) -----------------------------------
const DEFAULTS = {
  effect: 'duotone', color: '#2251ff', color2: '#f8fafc',
  levels: 4, threshold: 128, amount: 18, degrees: 120, strength: 55,
};

// --- pure-pixel effects, verbatim bodies ------------------------------------
function duotonePixel(rgba, colorA = DEFAULTS.color, colorB = DEFAULTS.color2) {
  const data = new Uint8ClampedArray(rgba);
  const [r1, g1, b1] = hexToRgb(colorA);
  const [r2, g2, b2] = hexToRgb(colorB);
  for (let i = 0; i < data.length; i += 4) {
    const lum = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
    data[i] = r2 + (r1 - r2) * lum;
    data[i + 1] = g2 + (g1 - g2) * lum;
    data[i + 2] = b2 + (b1 - b2) * lum;
  }
  return [...data];
}

function posterizePixel(rgba, levelsRaw = DEFAULTS.levels) {
  const data = new Uint8ClampedArray(rgba);
  const levels = Math.max(2, Math.min(16, Math.round(levelsRaw)));
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c += 1) data[i + c] = Math.round((Math.round((data[i + c] / 255) * (levels - 1)) / (levels - 1)) * 255);
  }
  return [...data];
}

function thresholdPixel(rgba, thresholdRaw = DEFAULTS.threshold) {
  const data = new Uint8ClampedArray(rgba);
  const threshold = Math.max(0, Math.min(255, Math.round(thresholdRaw)));
  for (let i = 0; i < data.length; i += 4) {
    const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    const v = lum >= threshold ? 255 : 0;
    data[i] = v; data[i + 1] = v; data[i + 2] = v;
  }
  return [...data];
}

function solarizePixel(rgba) {
  const data = new Uint8ClampedArray(rgba);
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c += 1) if (data[i + c] >= 128) data[i + c] = 255 - data[i + c];
  return [...data];
}

function invertPixel(rgba) {
  const data = new Uint8ClampedArray(rgba);
  for (let i = 0; i < data.length; i += 4) { data[i] = 255 - data[i]; data[i + 1] = 255 - data[i + 1]; data[i + 2] = 255 - data[i + 2]; }
  return [...data];
}

function grayscalePixel(rgba) {
  const data = new Uint8ClampedArray(rgba);
  for (let i = 0; i < data.length; i += 4) {
    const lum = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
    data[i] = lum; data[i + 1] = lum; data[i + 2] = lum;
  }
  return [...data];
}

// Emboss on a flat 3x3 tile: centre sees only identical neighbours, so it is
// exactly the interior-of-flat-field value. Kernel sum = 1, divisor 1, offset 128.
function embossFlatCentre(rgba) {
  const tile = new Uint8ClampedArray(3 * 3 * 4);
  for (let p = 0; p < 9; p += 1) tile.set(rgba, p * 4);
  convolve(tile, 3, 3, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 1, 128);
  const o = (1 * 3 + 1) * 4;
  return [...tile.subarray(o, o + 4)];
}

const INPUTS = {
  red: [255, 0, 0, 255],
  green: [0, 255, 0, 255],
  blue: [0, 0, 255, 255],
  grey128: [128, 128, 128, 255],
  white: [255, 255, 255, 255],
  black: [0, 0, 0, 255],
  custom: [200, 120, 60, 255], // rgb(200, 120, 60), a rust tone
};

const EFFECTS = {
  duotone: (p) => duotonePixel(p),
  posterize: (p) => posterizePixel(p, 4),
  posterize2: (p) => posterizePixel(p, 2),
  threshold: (p) => thresholdPixel(p, 128),
  solarize: (p) => solarizePixel(p),
  invert: (p) => invertPixel(p),
  grayscale: (p) => grayscalePixel(p),
  embossFlat: (p) => embossFlatCentre(p),
};

const results = {};
for (const [effect, fn] of Object.entries(EFFECTS)) {
  results[effect] = {};
  for (const [name, rgba] of Object.entries(INPUTS)) results[effect][name] = fn(rgba);
}

const alphaPixel = [255, 0, 0, 128];
const alphaCases = Object.fromEntries(
  Object.entries(EFFECTS).map(([name, fn]) => [name, fn(alphaPixel)]),
);

// Hand-checks (independent arithmetic):
// grayscale: red .299*255=76.245->76; green .587*255=149.685->150; blue .114*255=29.07->29;
//   grey128 ->128; custom .299*200+.587*120+.114*60 = 59.8+70.44+6.84=137.08->137
// duotone default: color1 #2251ff=(34,81,255), color2 #f8fafc=(248,250,252)
//   black lum0 -> color2 exactly (248,250,252); white lum1 -> color1 exactly (34,81,255)
//   red lum=76.245/255=0.299 -> (248-214*.299, 250-169*.299, 252+3*.299) = (184.014,199.469,252.897)->(184,199,253)
// threshold128: red lum 76.245 <128 ->0; green 149.685>=128 ->255; blue 29.07->0;
//   grey128 lum 128 >=128 ->255; custom 137.08->255
// posterize4 steps {0,85,170,255}: 200->round(200/255*3)=round(2.353)=2 ->170;
//   120->round(1.412)=1 ->85; 60->round(0.706)=1 ->85; 128->round(1.506)=2 ->170
// posterize2 steps {0,255}: 200->255, 120->round(.941*1)=1->255, 60->round(.471)=0->0, 128->round(1.004)=1->255
// solarize: channel >=128 flips: custom (200,120,60)->(55,120,60); grey128->(127,127,127)
const handChecks = {
  grayscaleCustom: { sum: 137.08, note: '.299*200 + .587*120 + .114*60 = 59.8 + 70.44 + 6.84 = 137.08 -> 137' },
  duotoneBlackIsColor2: results.duotone.black,
  duotoneWhiteIsColor: results.duotone.white,
  duotoneRedLum: 0.299,
  thresholdGrey128: results.threshold.grey128,
  solarizeCustom: results.solarize.custom,
  posterize4Custom: results.posterize.custom,
  posterize2Custom: results.posterize2.custom,
  embossKernelSum: [-2, -1, 0, -1, 1, 1, 0, 1, 2].reduce((a, b) => a + b, 0),
  alphaPreservedPurePixel: Object.fromEntries(Object.entries(alphaCases).map(([k, v]) => [k, v[3] === 128])),
  note: 'Emboss flat-centre = channel*1 + 128 clamped (kernel sums to 1, divisor 1, offset 128). blur/hue are ctx.filter (engine, WebKit ignores); grain uses Math.random so only bounds hold; vignette centre sits at the transparent gradient stop so only the centre is claimed exact.',
};

// Non-pixel / engine effects from code (images-extras.ts:1174-1204), recorded not replicated.
const engineEffects = {
  emboss: {
    engine: 'canvas pixel math (convolve kernel [-2,-1,0,-1,1,1,0,1,2], divisor 1, offset 128)',
    paramsUsed: 'none (no field read); file only',
    filenameSuffix: '-emboss.png',
    deterministic: true,
    probed: 'flat-tile centre via verbatim convolve (embossFlat)',
  },
  blur: {
    engine: 'ctx.filter = `blur(${amount}px)` then drawImage (singleOutput)',
    paramsUsed: 'amount, clamped Math.max(1, Math.min(30, Math.round(num(amount, 6)))); registry initial 18 so first-run blur is blur(18px)',
    filenameSuffix: '-blurred.png',
    deterministic: 'engine-implemented Gaussian; Playwright WebKit ignores ctx.filter and returns input unchanged',
    probed: 'not replicated; flat field unchanged on any normalised blur',
  },
  vignette: {
    engine: 'drawImage then radial gradient overlay rgba(0,0,0,0)->rgba(0,0,0,strength)',
    paramsUsed: 'strength clamped 0..100 then /100; registry initial 55 -> 0.55; inner radius 0.35*min(w,h), outer 0.75*max(w,h)',
    filenameSuffix: '-vignette.png',
    deterministic: 'centre (distance 0, inside inner stop) overlay alpha 0, so centre unchanged; corners engine-composited',
    probed: 'centre-only claim',
  },
  hue: {
    engine: 'ctx.filter = `hue-rotate(${deg}deg)` then drawImage (singleOutput)',
    paramsUsed: 'degrees, Math.round(num(degrees, 120)), no clamp; registry initial 120',
    filenameSuffix: '-hue.png',
    deterministic: 'engine-implemented CSS filter; Playwright WebKit ignores ctx.filter',
    probed: 'not replicated pixel-exact here',
  },
  grain: {
    engine: 'canvas pixel math with Math.random per pixel',
    paramsUsed: 'amount, clamped Math.max(2, Math.min(80, Math.round(num(amount, 22)))); registry initial 18',
    filenameSuffix: '-grain.png',
    deterministic: false,
    probed: 'bounds only: same n added to R,G,B of a pixel, n in [-amount, amount], clamped 0..255',
  },
};

// --- Tiny PNG fixture: hand-rolled PNG via zlib + crc32 ---------------------
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function writePng(path, width, height, rgbaRows) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0;
    raw.set(rgbaRows[y], rowStart + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const png = Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
  writeFileSync(path, png);
  return png.length;
}

// 420 x 60 px, seven opaque 60 px blocks.
const FIXTURE_BLOCKS = ['red', 'green', 'blue', 'grey128', 'white', 'black', 'custom'];
const fixtureWidth = 420;
const fixtureHeight = 60;
const blockWidth = 60;
const rows = [];
for (let y = 0; y < fixtureHeight; y += 1) {
  const row = new Uint8Array(fixtureWidth * 4);
  FIXTURE_BLOCKS.forEach((name, i) => {
    const [r, g, b, a] = INPUTS[name];
    for (let x = i * blockWidth; x < (i + 1) * blockWidth; x += 1) {
      const o = x * 4;
      row[o] = r; row[o + 1] = g; row[o + 2] = b; row[o + 3] = a;
    }
  });
  rows.push(row);
}

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..');
const fixtureDir = join(repoRoot, 'tests', 'fixtures', 'examples', 'image-effects');
mkdirSync(fixtureDir, { recursive: true });

const centres = FIXTURE_BLOCKS.map((name, i) => ({
  name, x: i * blockWidth + 30, y: 30, input: INPUTS[name],
}));

const pngBytes = writePng(join(fixtureDir, 'swatches.png'), fixtureWidth, fixtureHeight, rows);

const expectedFixture = Object.fromEntries(
  Object.keys(EFFECTS).map((effect) => [effect, centres.map((c) => results[effect][c.name])]),
);

const cases = {
  tool: 'image-effects',
  processor: 'src/tools/suite/images-extras.ts:1139-1220 (image-effects branch), :59-72 pixelOutput, :39-55 singleOutput, :85-109 convolve, :123-127 hexToRgb',
  registry: 'src/tools/suite/registry.ts:3848',
  descriptionClaim: 'Image Effects — 21 effects: duotone, halftone, sketch, emboss, edges, posterize and more.',
  actualEffectCount: 11,
  actualEffects: ['duotone', 'posterize', 'threshold', 'emboss', 'blur', 'vignette', 'hue', 'grain', 'solarize', 'invert', 'grayscale'],
  defaults: DEFAULTS,
  duotoneColors: { color: hexToRgb(DEFAULTS.color), color2: hexToRgb(DEFAULTS.color2) },
  inputs: INPUTS,
  results,
  alphaPixel: { input: alphaPixel, byEffect: alphaCases },
  handChecks,
  engineEffects,
  fixture: {
    file: 'swatches.png',
    width: fixtureWidth,
    height: fixtureHeight,
    blocks: centres,
    pngBytes,
    centres,
    expectedByEffect: expectedFixture,
  },
};

writeFileSync(join(fixtureDir, 'cases.json'), `${JSON.stringify(cases, null, 2)}\n`);
console.log(`Wrote ${join(fixtureDir, 'cases.json')}`);
console.log(`Wrote ${join(fixtureDir, 'swatches.png')} (${pngBytes} bytes, ${fixtureWidth}x${fixtureHeight})`);
for (const [effect, perInput] of Object.entries(results)) {
  console.log(`\n[${effect}]`);
  for (const [name, out] of Object.entries(perInput)) {
    console.log(`  ${name.padEnd(8)} ${JSON.stringify(INPUTS[name])} -> rgb(${out[0]}, ${out[1]}, ${out[2]}) a=${out[3]}`);
  }
}
console.log('\nAlpha by effect:', JSON.stringify(alphaCases));
console.log('\nHand-checks:', JSON.stringify(handChecks, null, 2));
