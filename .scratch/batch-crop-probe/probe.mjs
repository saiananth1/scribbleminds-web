// Probe for batch-crop landing worked example.
// Live processor (src/tools/suite/images-extras.ts, slug === 'batch-crop'):
//   target from ratio; if w/h > target: cw = round(h*target), ch = h
//   else: ch = round(w/target), cw = w
//   canvas cw x ch, ctx.drawImage(bitmap, (cw-w)/2, (ch-h)/2)  -> centre crop,
//   no resize, no stretch; PNG output; single file alone, 2+ as cropped-images.zip.
// Node has no canvas/createImageBitmap here, so this probe uses sharp extract
// at the same cw/ch and integer offsets where the offset is integral (all 1:1
// worked-example cases, plus 4:3/4:5 extras). Fractional-offset cases
// (wide 240x120 at 16:9 -> cw 213, offset -13.5) are logged by formula only.
// Browser canvas PNG byte counts will differ; dims/pixels are the invariants.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const fixtureDir = new URL('../../tests/fixtures/examples/batch-crop/', import.meta.url);
const outDir = new URL('./out/', import.meta.url);
await mkdir(fixtureDir, { recursive: true });
await mkdir(outDir, { recursive: true });

const RED = [224, 49, 49, 255];
const GREEN = [26, 152, 80, 255];
const BLUE = [34, 81, 255, 255];

function bandsRaw(width, height, vertical) {
  const raw = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = vertical ? x : y;
      const span = vertical ? width : height;
      const c = p < span / 3 ? RED : p < (2 * span) / 3 ? GREEN : BLUE;
      const o = (y * width + x) * 4;
      raw.set(c, o);
    }
  }
  return raw;
}

function squareAlphaRaw(size) {
  const raw = Buffer.alloc(size * size * 4); // transparent everywhere
  for (let y = 32; y < 128; y++) {
    for (let x = 32; x < 128; x++) {
      raw.set(GREEN, (y * size + x) * 4);
    }
  }
  return raw;
}

const fixtures = [
  { name: 'wide-stripes.png', width: 240, height: 120, raw: bandsRaw(240, 120, true) },
  { name: 'tall-stripes.png', width: 120, height: 240, raw: bandsRaw(120, 240, false) },
  { name: 'square-alpha.png', width: 160, height: 160, raw: squareAlphaRaw(160) },
];

const ratios = { '1:1': 1, '4:5': 0.8, '16:9': 16 / 9, '4:3': 4 / 3, '3:2': 1.5, '9:16': 9 / 16 };

function cropBox(w, h, target) {
  let cw = w, ch = h;
  if (w / h > target) cw = Math.round(h * target);
  else ch = Math.round(w / target);
  return { cw, ch, left: (w - cw) / 2, top: (h - ch) / 2 };
}

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * info.channels;
  return [...data.subarray(o, o + 4)];
}

const rows = [];
for (const f of fixtures) {
  const bytes = await sharp(f.raw, { raw: { width: f.width, height: f.height, channels: 4 } }).png().toBuffer();
  await writeFile(new URL(f.name, fixtureDir), bytes);
  const meta = await sharp(bytes).metadata();
  console.log(`fixture ${f.name} ${meta.format} ${meta.width}x${meta.height} bytes=${bytes.length} alpha=${!!meta.hasAlpha}`);

  // Worked example applied in landing/test: 1:1 for all three.
  const box = cropBox(f.width, f.height, ratios['1:1']);
  const out = await sharp(bytes).extract({ left: box.left, top: box.top, width: box.cw, height: box.ch }).png().toBuffer();
  const stem = f.name.replace(/\.[^.]+$/, '');
  const outName = `${stem}-crop-1x1.png`;
  await writeFile(new URL(outName, outDir), out);
  const outMeta = await sharp(out).metadata();
  const row = {
    input: f.name, inputBytes: bytes.length, inputFormat: meta.format,
    inputDims: `${meta.width}x${meta.height}`, inputHasAlpha: !!meta.hasAlpha,
    ratio: '1:1', cropBox: `${box.cw}x${box.ch} @ left=${box.left} top=${box.top}`,
    output: outName, outputBytes: out.length, outputFormat: outMeta.format,
    outputDims: `${outMeta.width}x${outMeta.height}`, outputHasAlpha: !!outMeta.hasAlpha,
  };
  rows.push(row);
  console.log(JSON.stringify(row));
}

// Pixel spot-checks proving centre (not left/top) crop on 1:1 outputs.
const wideOut = await readFile(new URL('wide-stripes-crop-1x1.png', outDir));
console.log('wide 1:1 pixel(0,60) expect RED (orig x=60)', await pixel(wideOut, 0, 60));
console.log('wide 1:1 pixel(60,60) expect GREEN (orig x=120)', await pixel(wideOut, 60, 60));
console.log('wide 1:1 pixel(119,60) expect BLUE (orig x=179)', await pixel(wideOut, 119, 60));
const tallOut = await readFile(new URL('tall-stripes-crop-1x1.png', outDir));
console.log('tall 1:1 pixel(60,0) expect RED (orig y=60)', await pixel(tallOut, 60, 0));
console.log('tall 1:1 pixel(60,60) expect GREEN (orig y=120)', await pixel(tallOut, 60, 60));
console.log('tall 1:1 pixel(60,119) expect BLUE (orig y=179)', await pixel(tallOut, 60, 119));
const sqOut = await readFile(new URL('square-alpha-crop-1x1.png', outDir));
console.log('square 1:1 pixel(80,80) expect GREEN centre', await pixel(sqOut, 80, 80));
console.log('square 1:1 pixel(8,8) expect transparent corner', await pixel(sqOut, 8, 8));

// Extra ratios with integral offsets, sharp-extracted.
const extras = [
  { file: 'wide-stripes.png', ratio: '4:3' },
  { file: 'square-alpha.png', ratio: '4:5' },
  { file: 'tall-stripes.png', ratio: '9:16' }, // fractional offset -> formula only below
];
for (const e of extras) {
  const bytes = await readFile(new URL(e.file, fixtureDir));
  const m = await sharp(bytes).metadata();
  const box = cropBox(m.width, m.height, ratios[e.ratio]);
  const integral = Number.isInteger(box.left) && Number.isInteger(box.top);
  console.log(`extra ${e.file} @${e.ratio}: box ${box.cw}x${box.ch} left=${box.left} top=${box.top} integral=${integral}`);
  if (integral) {
    const out = await sharp(bytes).extract({ left: box.left, top: box.top, width: box.cw, height: box.ch }).png().toBuffer();
    const om = await sharp(out).metadata();
    console.log(`  -> ${om.format} ${om.width}x${om.height} bytes=${out.length}`);
    rows.push({ input: e.file, ratio: e.ratio, cropBox: `${box.cw}x${box.ch} @ left=${box.left} top=${box.top}`, outputBytes: out.length, outputDims: `${om.width}x${om.height}` });
  }
}
// Fractional case logged by formula (canvas drawImage accepts .5 offsets; sharp extract does not).
console.log('extra wide-stripes.png @16:9 formula: cw=round(120*16/9)=213 ch=120 left=-13.5 top=0 (no sharp pixel probe)');

await writeFile(new URL('./probe-rows.json', import.meta.url), JSON.stringify(rows, null, 2));
console.log('fixtures written to tests/fixtures/examples/batch-crop/');
