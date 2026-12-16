// Probe: replicate slug === 'color-extractor' branch of
// src/tools/suite/images-workbench-suite.ts (lines 424-448) verbatim on
// decoded 64x64 RGBA pixel data. The browser branch first does
// ctx.drawImage(bitmap, 0, 0, 64, 64); fixtures here are exactly 64x64 so
// that step is the identity on pixel values (verified live by the
// Playwright spec). Resampling of non-64x64 sources is browser canvas
// behaviour and is NOT replicated by sharp here.
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const outDir = fileURLToPath(new URL('../../tests/fixtures/examples/color-extractor/', import.meta.url));
await mkdir(outDir, { recursive: true });

// ---- verbatim port of the counting branch (lines 429-447) ----
function extract(data, fileName) {
  const buckets = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = Math.min(255, Math.round(data[i] / 32) * 32);
    const g = Math.min(255, Math.round(data[i + 1] / 32) * 32);
    const b = Math.min(255, Math.round(data[i + 2] / 32) * 32);
    const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
    buckets.set(hex, (buckets.get(hex) ?? 0) + 1);
  }
  const top = [...buckets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const total = top.reduce((s, [, c]) => s + c, 0) || 1;
  return {
    meta: `Top ${top.length} quantized colors from ${fileName}`,
    swatchBackground: `linear-gradient(90deg, ${top.map(([hex], i) => `${hex} ${Math.round((i / top.length) * 100)}%, ${hex} ${Math.round(((i + 1) / top.length) * 100)}%`).join(', ')})`,
    rows: [['HEX', 'Share'], ...top.map(([hex, count]) => [hex, `${((count / total) * 100).toFixed(1)}%`])],
    text: top.map(([hex]) => hex).join('\n'),
    counts: top,
    totalCountedAllBuckets: [...buckets.values()].reduce((a, b) => a + b, 0),
    bucketCount: buckets.size,
  };
}

const q = (v) => Math.min(255, Math.round(v / 32) * 32);
console.log('channel quantize:', [0, 15, 16, 31, 32, 47, 48, 224, 239, 240, 255].map((v) => `${v}->${q(v)}`).join(' '));

function canvas64(fill) {
  const buf = Buffer.alloc(64 * 64 * 4);
  for (let y = 0; y < 64; y += 1) for (let x = 0; x < 64; x += 1) {
    const [r, g, b, a] = fill(x, y);
    const o = (y * 64 + x) * 4;
    buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; buf[o + 3] = a;
  }
  return buf;
}

async function writePng(name, raw) {
  const png = await sharp(raw, { raw: { width: 64, height: 64, channels: 4 } }).png().toBuffer();
  await writeFile(new URL(name, `file://${outDir}/`), png);
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => [...data.subarray((y * 64 + x) * 4, (y * 64 + x) * 4 + 4)];
  console.log(`\n== ${name} (${png.length} bytes, ${info.width}x${info.height}) spots: (0,0)=${px(0,0)} (32,0)=${px(32,0)} (48,0)=${px(48,0)} (0,63)=${px(0,63)} (63,63)=${px(63,63)}`);
  const out = extract(data, name);
  console.log('meta:', out.meta);
  console.log('rows:', JSON.stringify(out.rows));
  console.log('text:', JSON.stringify(out.text));
  console.log('counts:', JSON.stringify(out.counts), 'buckets:', out.bucketCount, 'counted(all buckets):', out.totalCountedAllBuckets);
  console.log('swatch:', out.swatchBackground);
  return { png, out };
}

// blocks.png: vertical stripes 32 / 16 / 16 columns
await writePng('blocks.png', canvas64((x) => x < 32 ? [255, 0, 0, 255] : x < 48 ? [32, 96, 255, 255] : [0, 128, 0, 255]));

// alpha.png: quadrants TL alpha0 yellow, TR alpha127 magenta, BL alpha128 cyan, BR opaque white
await writePng('alpha.png', canvas64((x, y) => {
  if (y < 32) return x < 32 ? [255, 255, 0, 0] : [255, 0, 255, 127];
  return x < 32 ? [0, 255, 255, 128] : [255, 255, 255, 255];
}));

// quantize-edges.png: 4 stripes of 16 columns at bucket boundaries
await writePng('quantize-edges.png', canvas64((x) => {
  if (x < 16) return [15, 16, 47, 255];
  if (x < 32) return [16, 48, 240, 255];
  if (x < 48) return [34, 81, 255, 255];
  return [255, 255, 255, 255];
}));

// ten-bands.png: horizontal bands, rows 20/14/10/7/5/3/2/1/1/1
const bandColors = [
  [255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0], [255, 0, 255],
  [0, 255, 255], [255, 255, 255], [0, 0, 0], [128, 128, 128], [32, 96, 255],
];
const bandRows = [20, 14, 10, 7, 5, 3, 2, 1, 1, 1];
const bandOfY = [];
bandRows.forEach((n, i) => { for (let k = 0; k < n; k += 1) bandOfY.push(i); });
await writePng('ten-bands.png', canvas64((x, y) => [...bandColors[bandOfY[y]], 255]));

// synthetic: all transparent (alpha 0 everywhere)
{
  const out = extract(canvas64(() => [255, 255, 0, 0]), 'transparent.png');
  console.log('\n== synthetic all-transparent: meta:', JSON.stringify(out.meta), 'rows:', JSON.stringify(out.rows), 'text:', JSON.stringify(out.text), 'swatch:', JSON.stringify(out.swatchBackground));
}
// synthetic: single brand-blue 64x64
{
  const out = extract(canvas64(() => [34, 81, 255, 255]), 'blue.png');
  console.log('== synthetic single #2251ff: rows:', JSON.stringify(out.rows), 'counts:', JSON.stringify(out.counts));
}
// synthetic: alpha boundary pair
{
  const out127 = extract(canvas64(() => [255, 0, 0, 127]), 'a127.png');
  const out128 = extract(canvas64(() => [255, 0, 0, 128]), 'a128.png');
  console.log('== alpha 127 rows:', JSON.stringify(out127.rows), '| alpha 128 rows:', JSON.stringify(out128.rows));
}
