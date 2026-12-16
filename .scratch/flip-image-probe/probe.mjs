// Probe for flip-image landing. Code-equivalent path:
// src/tools/image/image-edits.ts:206  vertical -> image.flip(), else image.flop()
// ImageMagick flop = mirror left-right, flip = mirror top-bottom.
// sharp equivalents: .flop() (horizontal mirror) and .flip() (vertical mirror).
// Output naming (process-image.ts:125-127): base name stripped of extension + "-flip" + ".png"
// Source fixture name halves.png -> download halves-flip.png, format PNG (image-edits.ts:236 encode png).
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const scratchOut = here;
const publicOut = path.join(root, 'public/examples/flip-image');
await mkdir(scratchOut, { recursive: true });
await mkdir(publicOut, { recursive: true });

const W = 240, H = 120;
// Four distinct quadrants so BOTH axes are provable from corner pixels.
// Top row: left red / right blue (the requested left/right halves).
// Bottom row differs so a top-to-bottom flip is also detectable.
const TL = [224, 49, 49, 255];   // red
const TR = [37, 99, 235, 255];   // blue
const BL = [245, 180, 0, 255];   // amber
const BR = [22, 163, 74, 255];   // green

const raw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const top = y < H / 2, left = x < W / 2;
    const c = top ? (left ? TL : TR) : (left ? BL : BR);
    const o = (y * W + x) * 4;
    raw[o] = c[0]; raw[o+1] = c[1]; raw[o+2] = c[2]; raw[o+3] = c[3];
  }
}

const source = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
const leftToRight = await sharp(source).flop().png().toBuffer();   // direction=horizontal -> flop
const topToBottom = await sharp(source).flip().png().toBuffer();   // direction=vertical -> flip

async function corners(buf, label) {
  const meta = await sharp(buf).metadata();
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
  return {
    label, format: meta.format, width: info.width, height: info.height, channels: info.channels,
    bytes: buf.length,
    TL: px(0, 0), TR: px(info.width - 1, 0), BL: px(0, info.height - 1), BR: px(info.width - 1, info.height - 1),
    // mid-quadrant samples away from the centre seam
    TLc: px(10, 10), TRc: px(info.width - 11, 10), BLc: px(10, info.height - 11), BRc: px(info.width - 11, info.height - 11),
  };
}

const results = [
  await corners(source, 'source halves.png'),
  await corners(leftToRight, 'Left to right (flop) halves-flip.png'),
  await corners(topToBottom, 'Top to bottom (flip) halves-flip.png'),
];
for (const r of results) console.log(JSON.stringify(r, null, 2));

const names = { 'source halves.png': 'halves.png', 'Left to right (flop) halves-flip.png': 'flipped-left-to-right.png', 'Top to bottom (flip) halves-flip.png': 'flipped-top-to-bottom.png' };
const bufs = { 'source halves.png': source, 'Left to right (flop) halves-flip.png': leftToRight, 'Top to bottom (flip) halves-flip.png': topToBottom };
for (const [label, buf] of Object.entries(bufs)) {
  await writeFile(path.join(scratchOut, names[label]), buf);
  await writeFile(path.join(publicOut, names[label]), buf);
}
await writeFile(path.join(scratchOut, 'probe-results.json'), JSON.stringify(results, null, 2) + '\n');
console.log('wrote', scratchOut, publicOut);
