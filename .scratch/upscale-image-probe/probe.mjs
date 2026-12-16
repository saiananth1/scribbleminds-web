import { mkdir, writeFile, readFile, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

// Code refs (verified before writing):
// - src/tools/image/edit-tools.ts:145-151 upscale-image: select 'factor' Enlargement {2:'2x',3:'3x',4:'4x'} initial '2' (default 2x).
// - src/tools/image/image-edits.ts:203 case 'upscale': scale(image, Number(fields.factor))
// - image-edits.ts:26-28 scale(): resize(image, max(1,round(w*factor)), max(1,round(h*factor)))
// - image-edits.ts:19-23 resize(): checkDimensions(w,h) then image.resize(MagickGeometry `${w}x${h}!`, FilterType.Lanczos)
// - src/tools/image/formats.ts: maxDimension=4096, maxPixels=12_500_000; checkDimensions throws 'dimensions'
//   -> imageMessages.dimensions = 'This image exceeds the dimension or frame limits. Try a smaller image or a shorter animation.'
// - image-edits.ts:236 return encode(image,'png') extension 'png' (8-bit sRGB PNG, alpha preserved by codec path)
// - src/tools/image/process-image.ts:126-127 filename = base + '-upscale' + '.png' for edit='upscale'.
// - NO ML model: grep model/tensorflow/onnx/Real-ESRGAN/super-resolution in src/tools/image found nothing.
//   Browser path is ImageMagick WASM Lanczos only. Sharp equivalent here: kernel lanczos3, fit:'fill'
//   to the computed target dims (same rounding). PNG byte lengths below are sharp-encoded probe files,
//   NOT claimed byte-identical to the browser Magick PNG encoder; dims/filenames are the contract.

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '../..');
const publicDir = path.join(root, 'public/examples/upscale-image');
await mkdir(dir, { recursive: true });
await mkdir(publicDir, { recursive: true });
await mkdir(path.join(dir, 'outputs'), { recursive: true });

const fixturePath = path.join(root, 'tests/fixtures/image-tools/scene.png'); // 120x80, 4 colours
const inputBuf = await readFile(fixturePath);
const inputPub = path.join(publicDir, 'scene.png');
await copyFile(fixturePath, inputPub);

async function stats(buf, label) {
  const meta = await sharp(buf).metadata();
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const colours = new Set();
  let maxAdjacentDelta = 0;
  // Row through centre of red block: original y=40 (29..43 red). Scaled centre y = floor(h/2)
  const cy = Math.floor(info.height / 2);
  let prev = null;
  let prevX = -1;
  const row = [];
  for (let x = 0; x < info.width; x++) {
    const o = (cy * info.width + x) * 4;
    const px = [data[o], data[o+1], data[o+2], data[o+3]];
    colours.add(px.join(','));
    if (prev) {
      const d = Math.max(Math.abs(px[0]-prev[0]), Math.abs(px[1]-prev[1]), Math.abs(px[2]-prev[2]));
      if (d > maxAdjacentDelta) maxAdjacentDelta = d;
    }
    prev = px; prevX = x;
    row.push(px);
  }
  // Edge transition: first blue->background edge on centre row.
  // Original: bg (233,236,239) for x<24, blue (20,92,174) x>=24. Scaled edge starts at 24*factor.
  // Measure run from first pixel that differs from pure blue (left edge) to first pure bg pixel after it.
  const isBlue = (p) => p[0]===20 && p[1]===92 && p[2]===174;
  const isBg = (p) => p[0]===233 && p[1]===236 && p[2]===239;
  // find leftmost blue interior then scan right to bg at right edge (x ~ 93*factor)
  let leftEdgeRun = null;
  // scan centre row for last blue pixel where next is not blue (right edge of blue rect)
  let lastBlue = -1;
  for (let x=0;x<row.length;x++) if (isBlue(row[x])) lastBlue = x;
  let firstBgAfter = -1;
  for (let x=lastBlue+1;x<row.length;x++) if (isBg(row[x])) { firstBgAfter = x; break; }
  // transition width = pixels strictly between last pure blue and first pure bg, plus endpoints info
  const transitionPixels = (lastBlue>=0 && firstBgAfter>=0) ? (firstBgAfter - lastBlue - 1) : null;
  const transitionSample = (lastBlue>=0) ? row.slice(Math.max(0,lastBlue-1), Math.min(row.length, firstBgAfter+2)) : [];
  return {
    label, width: meta.width, height: meta.height, format: meta.format, hasAlpha: meta.hasAlpha,
    bytes: buf.length, uniqueColoursCentreRow: null, uniqueColoursAll: colours.size,
    maxAdjacentDeltaCentreRow: maxAdjacentDelta,
    centreRowY: cy,
    rightBlueEdge: { lastPureBlueX: lastBlue, firstPureBgXAfter: firstBgAfter, intermediatePixels: transitionPixels, sample: transitionSample },
  };
}

const results = [];
results.push(await stats(inputBuf, 'original'));

for (const factor of [2, 3, 4]) {
  const meta = await sharp(inputBuf).metadata();
  const tw = Math.max(1, Math.round(meta.width * factor));
  const th = Math.max(1, Math.round(meta.height * factor));
  // checkDimensions equivalent (formats.ts 4096 / 12_500_000)
  const withinCaps = tw <= 4096 && th <= 4096 && tw*th <= 12_500_000;
  const buf = await sharp(inputBuf).resize({ width: tw, height: th, fit: 'fill', kernel: sharp.kernel.lanczos3 }).png().toBuffer();
  const name = factor === 2 ? 'scene-upscale.png' : `scene-upscale-${factor}x.png`;
  await writeFile(path.join(dir, 'outputs', name), buf);
  // Publish only the 2x (default) and 4x (maximum) shown on the landing; 3x stays in outputs/.
  if (factor !== 3) await writeFile(path.join(publicDir, name), buf);
  const s = await stats(buf, `${factor}x`);
  s.factor = factor; s.withinCaps = withinCaps; s.publishedAs = name;
  s.downloadFilenameInTool = 'scene-upscale.png'; // process-image.ts: base + '-upscale.png' for any factor
  results.push(s);
  console.log(s.label, tw+'x'+th, buf.length+'B', 'uniqueAll='+s.uniqueColoursAll, 'maxDeltaCentreRow='+s.maxAdjacentDeltaCentreRow, 'edgeIntermediate='+s.rightBlueEdge.intermediatePixels);
}
console.log('original', results[0].width+'x'+results[0].height, results[0].bytes+'B', 'uniqueAll='+results[0].uniqueColoursAll, 'maxDelta='+results[0].maxAdjacentDeltaCentreRow, 'edgeIntermediate='+results[0].rightBlueEdge.intermediatePixels);

// Cap refusal arithmetic (code: checkDimensions before resize)
const capCases = [];
for (const [w,h,f] of [[120,80,4],[1024,80,4],[1025,80,4],[1100,100,4],[2000,2000,2],[500,500,4]]) {
  const tw = Math.round(w*f), th = Math.round(h*f);
  capCases.push({ input:`${w}x${h}`, factor:f, output:`${tw}x${th}`, pixels: tw*th, refused: tw>4096||th>4096||tw*th>12_500_000 });
}
console.log('capCases', capCases);

await writeFile(path.join(dir, 'results.json'), JSON.stringify({ results, capCases, note: 'sharp lanczos3 probe; browser uses ImageMagick FilterType.Lanczos (image-edits.ts:22). Dims/filename contract identical; PNG bytes may differ by encoder.' }, null, 2)+'\n');
console.log('wrote', publicDir);
