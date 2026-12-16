import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
const dir = fileURLToPath(new URL('./', import.meta.url));
function chunks(buf) {
  const b = Buffer.from(buf);
  const out = [];
  out.push(`RIFF=${b.toString('ascii',0,4)} WEBP=${b.toString('ascii',8,12)} riffSize=${b.readUInt32LE(4)}`);
  let o = 12;
  while (o + 8 <= b.length) {
    const tag = b.toString('ascii', o, o+4);
    const size = b.readUInt32LE(o+4);
    out.push(`${tag}(${size})@${o}`);
    o += 8 + size + (size % 2);
  }
  return out.join(' ');
}
const rgb = (x,y) => [20+30*x, 30+40*y, 10+15*x+20*y];
const ALPHAS = [0,32,64,96,128,160,192,255];
const logical32 = (x,y) => [...rgb(x,y), ALPHAS[x]];
const logical24 = (x,y) => [...rgb(x,y), 255];
for (const f of ['bottom24-blank.webp','top32-blank.webp','rle-blank.webp','top32-q75.webp','bottom24-q75.webp','top32-q100.webp','bottom24-fit4.webp']) {
  const buf = await readFile(dir+f);
  console.log(`${f}: ${buf.length}B ${chunks(buf)}`);
}
async function stats(file, logical, w, h, label) {
  const buf = await readFile(dir+file);
  const r = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x,y) => { const o=(y*r.info.width+x)*r.info.channels; return [...r.data.subarray(o,o+4)]; };
  let maxAll=0, maxVisibleRGB=0, maxAlpha=0, nVisDiff=0;
  const samples=[];
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const got=px(x,y), want=logical(x,y);
    const dAll=Math.max(...got.map((v,i)=>Math.abs(v-want[i])));
    if (dAll>maxAll) maxAll=dAll;
    maxAlpha=Math.max(maxAlpha, Math.abs(got[3]-want[3]));
    if (want[3]>0) {
      const d=Math.max(Math.abs(got[0]-want[0]),Math.abs(got[1]-want[1]),Math.abs(got[2]-want[2]));
      if (d>maxVisibleRGB) maxVisibleRGB=d;
      if (d>0) nVisDiff++;
      if (samples.length<3 && d>15) samples.push(`(${x},${y}) got ${got} want ${want} d=${d}`);
    }
  }
  console.log(`${label}: maxAll=${maxAll} maxVisibleRGB=${maxVisibleRGB} maxAlphaDiff=${maxAlpha} visibleRGBdiffPixels=${nVisDiff}/${w*h-(h)} samples ${samples.join('; ')}`);
  // alpha sweep at row y=2
  console.log(`  alpha row2: ${[...Array(w).keys()].map(x=>px(x,2)[3]).join(',')} want ${[...Array(w).keys()].map(x=>logical(x,2)[3]).join(',')}`);
  console.log(`  (0,0)=${px(0,0)} (7,0)=${px(7,0)} (4,2)=${px(4,2)} (0,5)=${px(0,Math.min(5,h-1))}`);
}
await stats('top32-blank.webp', logical32, 8, 6, 'top32 blank');
await stats('top32-q75.webp', logical32, 8, 6, 'top32 q75');
await stats('bottom24-q75.webp', logical24, 8, 6, 'bottom24 q75');
await stats('top32-q100.webp', logical32, 8, 6, 'top32 q100 typed');
await stats('bottom24-blank.webp', logical24, 8, 6, 'bottom24 blank');
// VP8X flags detail for alpha files
for (const f of ['top32-blank.webp','top32-q75.webp','bottom24-blank.webp']) {
  const b = Buffer.from(await readFile(dir+f));
  const i = b.indexOf('VP8X');
  if (i>=0) console.log(f, 'VP8X flags byte', b[i+8], 'canvas', b.readUIntLE(i+12,3), b.readUIntLE(i+15,3));
  const j = b.indexOf('VP8L'); if (j>=0) console.log(f, 'VP8L sig byte', b[j+8]);
  const k = b.indexOf('VP8 '); if (k>=0) console.log(f, 'VP8 lossy start bytes', [...b.subarray(k+8,k+11)]);
  const a = b.indexOf('ALPH'); if (a>=0) console.log(f, 'ALPH chunk at', a);
}
