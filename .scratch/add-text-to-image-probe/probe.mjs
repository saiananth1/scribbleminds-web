// Probe for src/tools/definitions/add-text-to-image/landing.astro
// Mirrors src/tools/suite/images-extras.ts `add-text-to-image` (lines 1103-1137):
//   text = String(values.text||'').trim(); empty -> 'Enter text to place on the image.'
//   sizePct = clamp(num('size',6), 2, 30)
//   fontPx = max(12, round(bitmap.height * sizePct/100))
//   font = `700 ${fontPx}px Inter, sans-serif`; fillStyle=color (default #ffffff)
//   baseline alphabetic; positions:
//     bottom-center [w/2, h-fontPx*0.8,'center']  top-center [w/2, fontPx*1.1,'center']
//     bottom-left [fontPx*0.6, h-fontPx*0.8,'left'] bottom-right [w-fontPx*0.6, h-fontPx*0.8,'right']
//     center [w/2, h/2,'center']
//   outline(default on): strokeStyle rgba(0,0,0,0.65), lineWidth max(2,fontPx/12), strokeText then fillText
//   canvas = bitmap.width x bitmap.height (same dims); output `${stem}-text.png`
//   makeCanvas: w*h > 40,000,000 -> 'Image exceeds the 40-megapixel browser canvas limit.'
//
// EQUIVALENCE: CanvasRenderingContext2D fillText/strokeText (Inter 700) cannot run in Node.
// This probe mirrors the geometry exactly with sharp + an SVG text layer at the same
// font size/weight/baseline/anchor, stroke paint-order behind the fill. Glyph shapes,
// anti-aliasing and PNG bytes differ from the browser canvas; canvas dimensions,
// baseline positions, colour fills and pixel preservation outside the glyphs are identical.
// White/dark glyph pixel counts are therefore asserted as ranges, never exact glyph pixels.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import sharp from 'sharp';

const srcPath = fileURLToPath(new URL('../../tests/fixtures/image-tools/scene.png', import.meta.url));
const outDir = fileURLToPath(new URL('../../tests/fixtures/examples/add-text-to-image/', import.meta.url));
await mkdir(outDir, { recursive: true });

const TEXT = 'Harbour';

function geometry(width, height, sizePctRaw = 6, position = 'bottom-center') {
  const sizePct = Math.max(2, Math.min(30, sizePctRaw));
  const fontPx = Math.max(12, Math.round((height * sizePct) / 100));
  const outlineWidth = Math.max(2, fontPx / 12);
  const positions = {
    'bottom-center': [width / 2, height - fontPx * 0.8, 'center'],
    'top-center': [width / 2, fontPx * 1.1, 'center'],
    'bottom-left': [fontPx * 0.6, height - fontPx * 0.8, 'left'],
    'bottom-right': [width - fontPx * 0.6, height - fontPx * 0.8, 'right'],
    center: [width / 2, height / 2, 'center'],
  };
  const [x, y, anchor] = positions[position] ?? positions['bottom-center'];
  return { width, height, sizePct, fontPx, outlineWidth, x, y, anchor };
}

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}

async function bandCounts(buffer, y0, y1) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let white = 0, dark = 0;
  for (let y = y0; y < y1; y++) for (let x = 0; x < info.width; x++) {
    const o = (y * info.width + x) * 4;
    if (data[o] >= 250 && data[o + 1] >= 250 && data[o + 2] >= 250) white++;
    if (data[o] < 130 && data[o + 1] < 130 && data[o + 2] < 130) dark++;
  }
  return { white, dark };
}

function svgTextLayer(g, { color = '#ffffff', outline = true, text = TEXT } = {}) {
  const anchor = g.anchor === 'left' ? 'start' : g.anchor; // SVG: start|middle|end
  const stroke = outline
    ? ` stroke="rgba(0,0,0,0.65)" stroke-width="${g.outlineWidth}" paint-order="stroke"`
    : '';
  const svg = `<svg width="${g.width}" height="${g.height}" xmlns="http://www.w3.org/2000/svg">`
    + `<text x="${g.x}" y="${g.y}" font-family="Inter, sans-serif" font-size="${g.fontPx}" font-weight="700" fill="${color}" text-anchor="${anchor}"${stroke}>${text}</text></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function render(src, opts) {
  const g = geometry(120, 80, opts.size ?? 6, opts.position ?? 'bottom-center');
  const layer = await svgTextLayer(g, opts);
  const buf = await sharp(src).composite([{ input: layer, top: 0, left: 0 }]).png().toBuffer();
  return { g, buf };
}

// --- geometry table (processor formulas) ---
console.log('geometry table: height x size% -> fontPx / outlineWidth / baseline positions');
for (const h of [80, 300, 1080]) {
  for (const pct of [2, 6, 15, 30]) {
    const g = geometry(120, h, pct, 'bottom-center');
    const t = geometry(120, h, pct, 'top-center');
    console.log(`  h=${h} size=${pct}% (clamped ${g.sizePct}%): fontPx=${g.fontPx} outline=${g.outlineWidth.toFixed(2)}px bottomY=${g.y} topY=${t.y} centreY=${h / 2}`);
  }
}
console.log(`  size 500 clamps to ${geometry(120, 80, 500).sizePct}%; size 0 clamps to ${geometry(120, 80, 0).sizePct}% (fontPx floor 12 still applies on 80px height)`);
console.log(`  default(scene 120x80, size 6): ${JSON.stringify(geometry(120, 80))}`);

// --- worked example: scene.png 120x80, "Harbour", defaults, bottom-center, outline on ---
const src = await readFile(srcPath);
const meta = await sharp(src).metadata();
console.log(`source: ${meta.width}x${meta.height} format=${meta.format} bytes=${src.length}`);

const bottom = await render(src, {});
const top = await render(src, { position: 'top-center' });
const noOutline = await render(src, { outline: false });
const centre = await render(src, { position: 'center' });

await writeFile(join(outDir, 'scene.png'), src);
await writeFile(join(outDir, 'scene-text.png'), bottom.buf);
await writeFile(join(outDir, 'scene-text-top.png'), top.buf);
await writeFile(join(outDir, 'scene-text-no-outline.png'), noOutline.buf);
await writeFile(join(outDir, 'scene-text-center.png'), centre.buf);

for (const [name, r] of [['bottom(default)', bottom], ['top', top], ['no-outline', noOutline], ['centre', centre]]) {
  const m = await sharp(r.buf).metadata();
  console.log(`${name}: ${m.width}x${m.height} bytes=${r.buf.length} fontPx=${r.g.fontPx} x=${r.g.x} y=${r.g.y} anchor=${r.g.anchor}`);
}
console.log(`src centre (50,35): ${await pixel(src, 50, 35)}`);
console.log(`bottom centre (50,35) unchanged: ${await pixel(bottom.buf, 50, 35)}`);
console.log(`bottom far corner (2,2) unchanged: ${await pixel(bottom.buf, 2, 2)} (src ${await pixel(src, 2, 2)})`);
console.log(`src bottom band white/dark: ${JSON.stringify(await bandCounts(src, 55, 80))}`);
console.log(`bottom band(55-80) white/dark: ${JSON.stringify(await bandCounts(bottom.buf, 55, 80))}`);
console.log(`top band(0-25) white/dark on bottom-default: ${JSON.stringify(await bandCounts(bottom.buf, 0, 25))}`);
console.log(`top band(0-25) white/dark on top variant: ${JSON.stringify(await bandCounts(top.buf, 0, 25))}`);
console.log(`bottom band(55-80) white/dark with outline OFF: ${JSON.stringify(await bandCounts(noOutline.buf, 55, 80))}`);
console.log(`centre band(30-50) white: ${JSON.stringify(await bandCounts(centre.buf, 30, 50))} (baseline y=40)`);

// long line: no wrap/slice in processor — one fillText of the whole trimmed string.
const long = await render(src, { text: 'Harbour lights at dawn over the quiet bay' });
console.log(`long-line variant (no wrap, clipped at canvas edges): bytes=${long.buf.length} band(55-80)=${JSON.stringify(await bandCounts(long.buf, 55, 80))}`);
await writeFile(join(outDir, 'scene-text-long.png'), long.buf);
console.log(`trim check: ${JSON.stringify(String('  Harbour  ').trim())}; no .slice() truncation exists for this slug (unlike add-caption slice(0,90))`);
