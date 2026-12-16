// Probe for blur-image landing claims.
// Mechanism in src/tools/suite/images-workbench-suite.ts (slug 'blur-image'):
//   radius = clamp(round(num('radius', 8)), 1, 40); ctx.filter = `blur(${radius}px)`;
//   ctx.drawImage(bitmap, 0, 0) onto same-size canvas; toBlob PNG.
// That is the browser CanvasRenderingContext2D.filter path: per MDN, blur(<length>)
// defines the standard deviation (sigma) of a Gaussian blur; 0 leaves input unchanged
// (unreachable here: UI min 1, code clamps min 1). No hand-rolled kernel in our code.
// This probe mirrors the Gaussian maths in Node with sharp blur(sigma) (sigma = px value)
// ONLY to bound expectations: browsers may approximate blur() differently (e.g. repeated
// box passes), so exact intermediate pixels are implementation-defined. Flat fields and
// far-from-edge endpoints are engine-independent; shape properties (midpoint ~127.5,
// monotonic ramp, wider radius = wider ramp) are what the spec asserts behaviourally.
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';

const fixtureDir = 'tests/fixtures/examples/blur-image';
await mkdir(fixtureDir, { recursive: true });

// --- fixtures (raw RGBA buffers encoded as PNG via sharp) ---
function encodePng(width, height, fillPixel) {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = fillPixel(x, y);
      const o = (y * width + x) * 4;
      data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = a;
    }
  }
  return sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

// impulse.png: 201x201 opaque black, one white pixel at centre (100,100)
const impulse = await encodePng(201, 201, (x, y) =>
  x === 100 && y === 100 ? [255, 255, 255, 255] : [0, 0, 0, 255]);
await writeFile(`${fixtureDir}/impulse.png`, impulse);

// step.png: 200x120, left half (x<100) opaque black, right half (x>=100) opaque white
const step = await encodePng(200, 120, (x) => (x < 100 ? [0, 0, 0, 255] : [255, 255, 255, 255]));
await writeFile(`${fixtureDir}/step.png`, step);

// flat.png: 160x120 solid rgb(90,140,200) opaque
const flat = await encodePng(160, 120, () => [90, 140, 200, 255]);
await writeFile(`${fixtureDir}/flat.png`, flat);

async function rowValues(buffer, y, xs, sigma) {
  const blurred = sigma === 0
    ? buffer
    : await sharp(buffer).blur(sigma).ensureAlpha().raw().toBuffer({ resolveWithObject: true }).then(({ data, info }) => ({ data, info }));
  const { data, info } = blurred.data ? blurred : await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return xs.map((x) => {
    const o = (y * info.width + x) * 4;
    return [data[o], data[o + 1], data[o + 2], data[o + 3]];
  });
}

// --- step profile along centre row y=60 at sigma 2 (custom) and 8 (default) ---
const stepXs = [52, 68, 84, 92, 96, 99, 100, 103, 107, 115, 131, 147];
const stepTable = {};
for (const sigma of [2, 8, 40]) {
  stepTable[sigma] = await rowValues(step, 60, stepXs, sigma);
}
// monotonicity + midpoint checks at sigma 8
const s8 = stepTable[8].map((p) => p[0]);
console.log('step xs        ', stepXs.join(' '));
for (const sigma of [2, 8, 40]) {
  console.log(`step sigma=${String(sigma).padEnd(2)} R values`, stepTable[sigma].map((p) => p[0]).join(' '));
}
console.log('step sigma8 monotonic non-decreasing:', s8.every((v, i) => i === 0 || v >= s8[i - 1]));
console.log('step sigma8 x99+x100 sum (expect ~255):', stepTable[8][5][0] + stepTable[8][6][0]);
console.log('step sigma8 alpha at x99:', stepTable[8][5][3], 'x100:', stepTable[8][6][3]);

// --- impulse spread along centre row y=100 at sigma 1,2,8,40 ---
const impulseOffsets = [0, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32];
const impulseXs = impulseOffsets.map((o) => 100 + o);
for (const sigma of [1, 2, 8, 40]) {
  const vals = await rowValues(impulse, 100, impulseXs, sigma);
  console.log(`impulse sigma=${String(sigma).padEnd(2)} offsets`, impulseOffsets.join(' '));
  console.log(`impulse sigma=${String(sigma).padEnd(2)} R values    `, vals.map((p) => p[0]).join(' '));
  console.log(`impulse sigma=${String(sigma).padEnd(2)} centre alpha `, vals[0][3]);
}

// --- flat field at sigma 8: centre exact? corners? ---
const flatBlurred = await sharp(flat).blur(8).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
function flatPx(x, y) {
  const o = (y * flatBlurred.info.width + x) * 4;
  return [...flatBlurred.data.subarray(o, o + 4)];
}
console.log('flat sigma8 centre (80,60):', flatPx(80, 60).join(','));
console.log('flat sigma8 corner (0,0):  ', flatPx(0, 0).join(','));
console.log('flat sigma8 near-edge (4,60):', flatPx(4, 60).join(','));

// theoretical discrete Gaussian impulse centre weight 1/(2*pi*sigma^2)*255 for reference
for (const s of [1, 2, 8]) {
  console.log(`theory impulse centre sigma=${s}: ${(255 / (2 * Math.PI * s * s)).toFixed(2)}`);
}

console.log('fixtures written:', `${fixtureDir}/impulse.png`, `${fixtureDir}/step.png`, `${fixtureDir}/flat.png`);
