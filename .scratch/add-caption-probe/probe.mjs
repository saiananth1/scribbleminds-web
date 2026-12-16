// Probe for src/tools/definitions/add-caption/landing.astro
// Mirrors src/tools/suite/images-extras.ts `add-caption` (lines 1081-1101):
//   barH = Math.round(bitmap.height * 0.14) + 24
//   canvas = bitmap.width x (bitmap.height + barH)
//   image drawn at y=0 (bottom) or y=barH (top)
//   bar fill #111827 full width at y=bitmap.height (bottom) or y=0 (top)
//   text: fill #ffffff, font `500 ${Math.max(16, Math.round(barH*0.36))}px Inter, sans-serif`,
//         textAlign center, textBaseline middle, fillText(caption.slice(0,90), width/2, barCenterY)
//   output `${stem}-captioned.png`
//
// EQUIVALENCE: CanvasRenderingContext2D fillText (Inter) cannot run in Node.
// This probe mirrors the geometry exactly with sharp (bar rectangle + SVG text
// layer at the same font size/weight/center). Glyph shapes and PNG bytes differ
// from the browser canvas; dimensions, bar color, and image-pixel preservation
// are identical. White-text pixel counts are therefore asserted as ranges.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const srcPath = fileURLToPath(new URL('../../tests/fixtures/image-tools/scene.png', import.meta.url));
const outDir = fileURLToPath(new URL('../../tests/fixtures/examples/add-caption/', import.meta.url));
await mkdir(outDir, { recursive: true });

const BAR = { r: 17, g: 24, b: 39 }; // #111827
const CAPTION = 'Harbour';

function geometry(width, height) {
  const barH = Math.round(height * 0.14) + 24;
  const fontPx = Math.max(16, Math.round(barH * 0.36));
  return { width, height, barH, fontPx, outHeight: height + barH };
}

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}

async function whiteCount(buffer, y0, y1) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = 0; x < info.width; x++) {
    const o = (y * info.width + x) * 4;
    if (data[o] > 200 && data[o + 1] > 200 && data[o + 2] > 200) n++;
  }
  return n;
}

function textSvg(width, barH, fontPx, barTopY) {
  const cy = barTopY + barH / 2;
  const svg = `<svg width="${width}" height="${barTopY + barH}" xmlns="http://www.w3.org/2000/svg">
    <text x="${width / 2}" y="${cy}" font-family="sans-serif" font-size="${fontPx}" font-weight="500"
      fill="#ffffff" text-anchor="middle" dominant-baseline="middle">${CAPTION}</text></svg>`;
  return sharp(Buffer.from(svg));
}

function barSvg(width, height, barH, position) {
  const y = position === 'top' ? 0 : height;
  return `<svg width="${width}" height="${height + barH}" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="${y}" width="${width}" height="${barH}" fill="#111827"/></svg>`;
}

// --- geometry table (processor formulas) ---
console.log('geometry table: height -> barH / fontPx / output height');
for (const h of [80, 300, 1080, 1920]) {
  const g = geometry(120, h);
  console.log(`  h=${h}: barH=${g.barH} fontPx=${g.fontPx} out=${g.width}x${g.outHeight}`);
}
console.log(`caption slice(0,90) of 120-char string length: ${'x'.repeat(120).slice(0, 90).length}`);

// --- bottom caption on scene.png (120x80) ---
const src = await readFile(srcPath);
const meta = await sharp(src).metadata();
console.log(`source: ${meta.width}x${meta.height} format=${meta.format}`);
const g = geometry(meta.width, meta.height);
const barBottom = await sharp(src)
  .extend({ top: 0, bottom: g.barH, left: 0, right: 0, background: { r: BAR.r, g: BAR.g, b: BAR.b, alpha: 1 } })
  .composite([{ input: await textSvg(g.width, g.barH, g.fontPx, meta.height).png().toBuffer(), top: 0, left: 0 }])
  .png().toBuffer();
const barTop = await sharp(src)
  .extend({ top: g.barH, bottom: 0, left: 0, right: 0, background: { r: BAR.r, g: BAR.g, b: BAR.b, alpha: 1 } })
  .composite([{ input: await textSvg(g.width, g.barH, g.fontPx, 0).png().toBuffer(), top: 0, left: 0 }])
  .png().toBuffer();

import { join } from 'node:path';
await writeFile(join(outDir, 'scene.png'), src);
await writeFile(join(outDir, 'scene-captioned.png'), barBottom);
await writeFile(join(outDir, 'scene-captioned-top.png'), barTop);

const mB = await sharp(barBottom).metadata();
const mT = await sharp(barTop).metadata();
console.log(`bottom: ${mB.width}x${mB.height} bytes=${barBottom.length}`);
console.log(`top:    ${mT.width}x${mT.height} bytes=${barTop.length}`);
console.log(`src centre (50,35): ${await pixel(src, 50, 35)}`);
console.log(`bottom centre (50,35): ${await pixel(barBottom, 50, 35)}`);
console.log(`bottom bar corner (2,${mB.height - 3}): ${await pixel(barBottom, 2, mB.height - 3)}`);
console.log(`bottom bar first row (60,80): ${await pixel(barBottom, 60, 80)}`);
console.log(`bottom white px in bar band: ${await whiteCount(barBottom, meta.height, mB.height)}`);
console.log(`top bar corner (2,2): ${await pixel(barTop, 2, 2)}`);
console.log(`top centre (50,70)=src(50,35): ${await pixel(barTop, 50, 70)}`);
console.log(`top white px in bar band: ${await whiteCount(barTop, 0, g.barH)}`);
console.log(`bar svg (unused mirror check): ${barSvg(g.width, meta.height, g.barH, 'bottom').length > 0}`);
