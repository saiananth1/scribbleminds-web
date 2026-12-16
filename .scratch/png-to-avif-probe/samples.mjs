import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
for (const f of ['palette.avif', 'gray.avif', 'bands.avif', 'bands-q100.avif', 'bands-q50.avif']) {
  const b = await readFile(new URL('./' + f, import.meta.url));
  const d = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; };
  console.log(f, b.length, `${d.info.width}x${d.info.height}`, [8, 24, 40, 56].map((x) => `${x},16=[${px(x, 16)}]`).join(' '));
}
for (const f of ['bands.png', 'palette.png', 'gray.png']) {
  const b = await readFile(new URL(`../../tests/fixtures/examples/png-to-avif/${f}`, import.meta.url));
  console.log(f, b.length, 'bitDepth', b[24], 'colorType', b[25], 'interlace', b[28]);
}
