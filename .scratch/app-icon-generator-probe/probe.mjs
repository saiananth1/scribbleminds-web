// Probe mirroring src/tools/suite/images-extras.ts app-icon-generator branch:
//   scale = max(size/bw, size/bh)  (cover), centred drawImage, PNG per size,
//   filenames icon-{size}.png, zipped (stored) as app-icons.zip.
// Browser canvas only -> mirrored here with sharp 'cover' + centre crop.
// Equivalence: sharp resize({width:size,height:size,fit:'cover',position:'centre'})
// performs the same cover-scale + centre-crop geometry; PNG bytes will differ
// from canvas toBlob encoding (encoder/resampling differ), dims/names match.
import sharp from 'sharp';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const SIZES = [1024, 512, 192, 180, 167, 152, 144, 128, 120, 96, 72, 48];
const outDir = join(process.cwd(), '.scratch/app-icon-generator-probe/outputs');
mkdirSync(outDir, { recursive: true });

// Deterministic 512x512 source: four quadrants + centre. TL red, TR green,
// BL blue, BR yellow, centre 64x64 white cross area. Corner pixels identify crop.
function buildSourceRaw(w, h) {
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    const cx = x >= w / 2, cy = y >= h / 2;
    let rgb = (!cx && !cy) ? [220, 38, 38] : (cx && !cy) ? [22, 163, 74] : (!cx && cy) ? [37, 99, 235] : [234, 179, 8];
    // centre marker: white 96x96 box centred
    if (Math.abs(x - w / 2) < 48 && Math.abs(y - h / 2) < 48) rgb = [255, 255, 255];
    data[o] = rgb[0]; data[o+1] = rgb[1]; data[o+2] = rgb[2]; data[o+3] = 255;
  }
  return data;
}

async function pixel(buf, x, y) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}

// --- square source 512x512 ---
const square = await sharp(buildSourceRaw(512, 512), { raw: { width: 512, height: 512, channels: 4 } }).png().toBuffer();
const fixturePath = join(process.cwd(), 'tests/fixtures/examples/app-icon-generator/square-logo.png');
writeFileSync(fixturePath, square);
console.log(`fixture square-logo.png ${square.length} bytes 512x512`);
console.log('corner TL', await pixel(square, 4, 4), 'centre', await pixel(square, 256, 256));

const rows = [];
for (const size of SIZES) {
  const buf = await sharp(square).resize(size, size, { fit: 'cover', position: 'centre' }).png().toBuffer();
  const meta = await sharp(buf).metadata();
  writeFileSync(join(outDir, `icon-${size}.png`), buf);
  rows.push({ size, file: `icon-${size}.png`, w: meta.width, h: meta.height, format: meta.format, bytes: buf.length,
    tl: await pixel(buf, Math.min(4, size-1), Math.min(4, size-1)), centre: await pixel(buf, Math.floor(size/2), Math.floor(size/2)) });
}
console.table(rows);

// --- non-square 480x240: proves centre-crop (cover), sides removed ---
const wideData = Buffer.alloc(480*240*4);
for (let y=0;y<240;y++) for(let x=0;x<480;x++){ const o=(y*480+x)*4;
  // left red third, middle green, right blue; centre white marker
  let rgb = x<160 ? [220,38,38] : x<320 ? [22,163,74] : [37,99,235];
  if (Math.abs(x-240)<32 && Math.abs(y-120)<32) rgb=[255,255,255];
  wideData[o]=rgb[0]; wideData[o+1]=rgb[1]; wideData[o+2]=rgb[2]; wideData[o+3]=255; }
const wide = await sharp(wideData, { raw: { width: 480, height: 240, channels: 4 } }).png().toBuffer();
writeFileSync(join(outDir, 'wide-source.png'), wide);
const cropped = await sharp(wide).resize(120, 120, { fit: 'cover', position: 'centre' }).png().toBuffer();
console.log('wide 480x240 -> icon-120 cover: TL', await pixel(cropped, 4, 4), 'centre', await pixel(cropped, 60, 60), 'dims', (await sharp(cropped).metadata()).width);
console.log('cover scale=max(120/480,120/240)=0.5 -> scaled 240x120, centre crop keeps original x 120..360 only; original leftmost 120px never appears');
// unique-edge proof: paint original x<120 purple; it must be absent from cover output left edge
const edgeData = Buffer.alloc(480*240*4);
for (let y=0;y<240;y++) for(let x=0;x<480;x++){ const o=(y*480+x)*4;
  const rgb = x<120 ? [128,0,128] : [22,163,74];
  edgeData[o]=rgb[0]; edgeData[o+1]=rgb[1]; edgeData[o+2]=rgb[2]; edgeData[o+3]=255; }
const edgeSrc = await sharp(edgeData, { raw: { width: 480, height: 240, channels: 4 } }).png().toBuffer();
const edgeOut = await sharp(edgeSrc).resize(120, 120, { fit: 'cover', position: 'centre' }).png().toBuffer();
console.log('purple-edge (x<120) cover TL', await pixel(edgeOut, 2, 60), '-> green proves left edge cropped away, no padding/letterbox');

// --- transparency kept: transparent corners survive ---
const transData = Buffer.alloc(256*256*4);
for (let y=0;y<256;y++) for(let x=0;x<256;x++){ const o=(y*256+x)*4;
  if (x<64 && y<64) { transData[o+3]=0; } else { transData[o]=220; transData[o+1]=38; transData[o+2]=38; transData[o+3]=255; } }
const trans = await sharp(transData, { raw: { width: 256, height: 256, channels: 4 } }).png().toBuffer();
const transOut = await sharp(trans).resize(48, 48, { fit: 'cover', position: 'centre' }).png().toBuffer();
console.log('transparent-corner 256 -> 48: TL alpha', (await pixel(transOut, 2, 2))[3], 'centre alpha', (await pixel(transOut, 24, 24))[3]);
console.log('canvas has no background fill in code -> transparency preserved, no opacity forcing');
