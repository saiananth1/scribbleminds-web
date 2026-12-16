// Probe for the batch-rotate landing worked example.
// Honest equivalent: the live tool (src/tools/suite/images-extras.ts,
// 'batch-rotate'/'image-transform' case) decodes each file with
// createImageBitmap(file) (no options), snaps degrees to the whitelist
// [0, 90, 180, 270] (anything else -> 0), then on canvas does
// translate(centre) -> rotate(degrees CW) -> optional scale(-1,1)/(1,-1)
// -> drawImage centred on a canvas of rotatedSize(w,h), and encodes PNG.
// Node has no canvas here, so this probe mirrors that transform with sharp:
// flop/flip first (canvas applies the later scale() to source points first),
// then rotate(degrees) clockwise, then PNG. Sharp byte counts differ from
// canvas.toBlob PNG bytes; dimensions, corner colours and alpha are the
// invariants the landing and the Playwright test assert.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const fixtureDir = new URL('../../tests/fixtures/examples/batch-rotate/', import.meta.url);
const outDir = new URL('./out/', import.meta.url);
await mkdir(fixtureDir, { recursive: true });
await mkdir(outDir, { recursive: true });

const RED = [224, 49, 49, 255];
const GREEN = [27, 158, 80, 255];
const BLUE = [37, 99, 235, 255];
const AMBER = [245, 180, 35, 255];
const CLEAR = [0, 0, 0, 0];
const WHITE = [255, 255, 255, 255];
const SQ = 48;

function cornerImage(width, height, brColor) {
  const data = Buffer.alloc(width * height * 4);
  const put = (x, y, [r, g, b, a]) => {
    const o = (y * width + x) * 4;
    data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = a;
  };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) put(x, y, WHITE);
  const square = (x0, y0, c) => { for (let y = y0; y < y0 + SQ; y++) for (let x = x0; x < x0 + SQ; x++) put(x, y, c); };
  square(0, 0, RED);                       // top-left
  square(width - SQ, 0, GREEN);            // top-right
  square(0, height - SQ, BLUE);            // bottom-left
  square(width - SQ, height - SQ, brColor); // bottom-right
  return data;
}

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * info.channels;
  return [...data.subarray(o, o + 4)];
}

async function corners(buffer) {
  const meta = await sharp(buffer).metadata();
  const w = meta.width, h = meta.height, i = 20;
  return {
    TL: await pixel(buffer, i, i),
    TR: await pixel(buffer, w - 1 - i, i),
    BL: await pixel(buffer, i, h - 1 - i),
    BR: await pixel(buffer, w - 1 - i, h - 1 - i),
  };
}

// Fixtures: the exact inputs of the landing worked example and the test.
const cornersPng = await sharp(cornerImage(240, 120, CLEAR), { raw: { width: 240, height: 120, channels: 4 } }).png().toBuffer();
const uprightPng = await sharp(cornerImage(120, 240, CLEAR), { raw: { width: 120, height: 240, channels: 4 } }).png().toBuffer();
const orientedJpg = await sharp(cornerImage(240, 120, AMBER), { raw: { width: 240, height: 120, channels: 4 } })
  .jpeg({ quality: 92 }).withMetadata({ orientation: 6 }).toBuffer();
await writeFile(new URL('corners.png', fixtureDir), cornersPng);
await writeFile(new URL('upright.png', fixtureDir), uprightPng);
await writeFile(new URL('oriented.jpg', fixtureDir), orientedJpg);
for (const [name, buf] of [['corners.png', cornersPng], ['upright.png', uprightPng], ['oriented.jpg', orientedJpg]]) {
  const m = await sharp(buf).metadata();
  console.log(`fixture ${name} bytes=${buf.length} format=${m.format} stored=${m.width}x${m.height} orientation=${m.orientation ?? 'none'} alpha=${!!m.hasAlpha}`);
  console.log(`  stored corners`, await corners(buf));
}

// Processor semantics mirrored from images-extras.ts lines 771-805.
const snap = (v) => ([0, 90, 180, 270].includes(Math.round(v)) ? Math.round(v) : 0);
const rotatedSize = (w, h, d) => (d === 90 || d === 270 ? [h, w] : [w, h]);

async function transform(buf, rawDegrees, flip) {
  const degrees = snap(rawDegrees);
  const m = await sharp(buf).metadata();
  const [rw, rh] = rotatedSize(m.width, m.height, degrees);
  let pipe = sharp(buf);
  if (flip === 'horizontal') pipe = pipe.flop();
  if (flip === 'vertical') pipe = pipe.flip();
  if (degrees) pipe = pipe.rotate(degrees);
  const png = await pipe.png().toBuffer();
  const om = await sharp(png).metadata();
  return { degrees, rotatedSizeDeclared: `${rw}x${rh}`, outDims: `${om.width}x${om.height}`, bytes: png.length, corners: await corners(png), png };
}

const rows = [];
for (const raw of [0, 45, 90, 180, 270, 360, -90, 89.6]) {
  const r = await transform(cornersPng, raw, 'none');
  const row = { input: 'corners.png 240x120', rawDegrees: raw, snapped: r.degrees, declared: r.rotatedSizeDeclared, out: r.outDims, bytes: r.bytes, corners: r.corners };
  rows.push(row);
  await writeFile(new URL(`corners-${r.degrees}deg.png`, outDir), r.png);
  console.log(JSON.stringify(row));
}
for (const flip of ['horizontal', 'vertical']) {
  const r0 = await transform(cornersPng, 0, flip);
  console.log(JSON.stringify({ input: 'corners.png', rawDegrees: 0, flip, snapped: r0.degrees, out: r0.outDims, bytes: r0.bytes, corners: r0.corners }));
  const r90 = await transform(cornersPng, 90, flip);
  console.log(JSON.stringify({ input: 'corners.png', rawDegrees: 90, flip, snapped: r90.degrees, out: r90.outDims, bytes: r90.bytes, corners: r90.corners }));
}
for (const raw of [90, 270]) {
  const r = await transform(uprightPng, raw, 'none');
  console.log(JSON.stringify({ input: 'upright.png 120x240', rawDegrees: raw, snapped: r.degrees, out: r.outDims, bytes: r.bytes, corners: r.corners }));
}

// EXIF: stored 240x120 with orientation 6 (= needs 90 CW to display upright).
// sharp rotate() with no angle auto-orients; explicit rotate(90) is logged to
// show sharp does not also auto-orient on an explicit angle.
const auto = await sharp(orientedJpg).rotate().png().toBuffer();
console.log(JSON.stringify({ exif: 'oriented.jpg stored 240x120 orientation 6', mode: 'sharp rotate() auto-orient', out: `${(await sharp(auto).metadata()).width}x${(await sharp(auto).metadata()).height}`, bytes: auto.length, corners: await corners(auto) }));
const explicit90 = await sharp(orientedJpg).rotate(90).png().toBuffer();
console.log(JSON.stringify({ exif: 'oriented.jpg', mode: 'sharp rotate(90) explicit', out: `${(await sharp(explicit90).metadata()).width}x${(await sharp(explicit90).metadata()).height}`, bytes: explicit90.length, corners: await corners(explicit90) }));

await writeFile(new URL('./probe-rows.json', import.meta.url), JSON.stringify(rows, null, 2));
console.log('fixtures written to tests/fixtures/examples/batch-rotate/, outputs to .scratch/batch-rotate-probe/out/');
