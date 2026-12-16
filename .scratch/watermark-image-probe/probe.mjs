// Watermark Image probe.
//
// The browser processor cannot be imported directly in Node:
// src/tools/image/image-edits.ts `overlayText` (lines 109-139) renders text
// with OffscreenCanvas (bold sans-serif, contrasting stroke, globalAlpha =
// opacity/100) into an RGBA layer, then composites it Over the image at
// (margin, y); `overlayLogo` (lines 143-163) resizes the logo with Magick,
// multiplies its alpha by opacity/100, and composites Over at the chosen
// corner. This probe mirrors the GEOMETRY AND BLEND MATHS of those calls
// with sharp instead (fontSize = floor(min(w,h)*size/100); margin =
// floor(min(w,h)*0.04); layer/band maths from the code below). Equivalence
// limits: glyph rasterisation (librsvg text vs browser canvas text) and PNG
// byte encoding differ from the browser download, so landing claims rest on
// measured pixels in the published probe files and on solid interiors away
// from anti-aliased edges, never on byte equality with a browser run.
//
// Fixture: deterministic 320x180 harbour scene (light sky, dark ground,
// red disc). Text example: "Scribbleminds", white, size 12% (fontSize 21px),
// placement bottom, opacity 60. Logo example: 80x80 teal disc logo, size 20%
// of image width (-> 64x64), corner bottom-right, opacity 50.
import { writeFile, mkdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('../../', import.meta.url));
const outPublic = `${root}public/examples/watermark-image/`;
const outProbe = `${root}.scratch/watermark-image-probe/`;
await mkdir(outPublic, { recursive: true });

const W = 320, H = 180;
const sky = '#c8d6e2', ground = '#232d3a', disc = '#c0392b';
const sourceSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
<rect width="${W}" height="90" fill="${sky}"/>
<rect y="90" width="${W}" height="90" fill="${ground}"/>
<circle cx="258" cy="52" r="26" fill="${disc}"/>
<rect y="89" width="${W}" height="2" fill="#ffffff"/>
</svg>`;
const source = await sharp(Buffer.from(sourceSvg)).png().toBuffer();

// --- text layer, mirroring overlayText geometry ---
const TEXT = 'Scribbleminds';
const opacity = 60, sizePct = 12;
const fontSize = Math.max(1, Math.floor(Math.min(W, H) * sizePct / 100)); // 21
const margin = Math.floor(Math.min(W, H) * 0.04); // 7
const layerW = W - margin * 2; // 306
const layerH = Math.min(H, Math.ceil(fontSize * 1.6)); // 34
const yBottom = Math.max(0, H - layerH - margin); // 139
const strokeW = Math.max(1, fontSize * 0.11); // 2.31
const textSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${layerW}" height="${layerH}">
<text x="${layerW / 2}" y="${layerH / 2}" text-anchor="middle" dominant-baseline="central"
font-family="sans-serif" font-weight="bold" font-size="${fontSize}px"
fill="#ffffff" stroke="#000000" stroke-width="${strokeW}" stroke-linejoin="round" paint-order="stroke"
opacity="${opacity / 100}">${TEXT}</text>
</svg>`;
const textLayer = await sharp(Buffer.from(textSvg)).png().toBuffer();
const watermarkedText = await sharp(source)
  .composite([{ input: textLayer, left: margin, top: yBottom }])
  .png().toBuffer();

// --- logo layer, mirroring overlayLogo geometry ---
const teal = '#0e7c7b';
const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80">
<circle cx="40" cy="40" r="30" fill="${teal}"/></svg>`;
const logo = await sharp(Buffer.from(logoSvg)).png().toBuffer();
const logoSizePct = 20, logoOpacity = 50;
const logoW = Math.floor(W * logoSizePct / 100); // scale 0.8 -> 64
const logoResized = await sharp(logo).resize({ width: logoW, height: logoW }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
// multiply alpha by 0.5, mirroring EvaluateOperator.Multiply on Alpha
for (let i = 3; i < logoResized.data.length; i += 4) logoResized.data[i] = Math.round(logoResized.data[i] * logoOpacity / 100);
const logoLayer = await sharp(logoResized.data, { raw: { width: logoResized.info.width, height: logoResized.info.height, channels: 4 } }).png().toBuffer();
const logoX = W - margin - logoW, logoY = H - margin - logoW; // 249, 109 (bottom-right)
const watermarkedLogo = await sharp(source)
  .composite([{ input: logoLayer, left: logoX, top: logoY }])
  .png().toBuffer();

for (const [name, buf] of Object.entries({
  'harbour-scene.png': source,
  'harbour-scene-watermark.png': watermarkedText,
  'logo.png': logo,
  'harbour-scene-logo-watermark.png': watermarkedLogo,
})) {
  await writeFile(`${outPublic}${name}`, buf);
  await writeFile(`${outProbe}${name}`, buf);
}

async function raw(buf) {
  const r = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * r.info.width + x) * 4; return [...r.data.subarray(o, o + 4)]; };
  return { info: r.info, px, data: r.data };
}
const srcR = await raw(source), txtR = await raw(watermarkedText), logoR = await raw(watermarkedLogo);

// most-changed pixel inside the text band (rows yBottom..yBottom+layerH)
let best = null, differingInBand = 0, differingOutside = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const a = srcR.px(x, y), b = txtR.px(x, y);
  const d = Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  const inBand = y >= yBottom && y < yBottom + layerH;
  if (d > 0) { if (inBand) differingInBand++; else differingOutside++; }
  if (inBand && (!best || d > best.delta)) best = { x, y, delta: d, before: a, after: b };
}
// an interior fill pixel: brightest after-pixel in the band
let fill = null;
for (let y = yBottom; y < yBottom + layerH; y++) for (let x = margin; x < W - margin; x++) {
  const b = txtR.px(x, y);
  const sum = b[0] + b[1] + b[2];
  if (!fill || sum > fill.sum) fill = { x, y, sum, before: srcR.px(x, y), after: b };
}
const logoCentre = { x: logoX + 32, y: logoY + 32 };
const measurements = {
  fixture: { width: W, height: H },
  textExample: {
    text: TEXT, opacityPct: opacity, sizePct, fontSizePx: fontSize, marginPx: margin,
    layer: { width: layerW, height: layerH }, bandTopPx: yBottom, strokeWidthPx: strokeW,
    bytes: { source: source.length, watermarked: watermarkedText.length },
    mostChangedPixelInBand: best,
    brightestPixelInBand: fill,
    differingPixelsInBand: differingInBand, differingPixelsOutsideBand: differingOutside,
    unchanged: { sky_10_10: [srcR.px(10, 10), txtR.px(10, 10)], groundLeft_20_155: [srcR.px(20, 155), txtR.px(20, 155)] },
    expectedWhiteAt60OverGround: [35, 45, 58].map((c) => Math.round(255 * 0.6 + c * 0.4)),
  },
  logoExample: {
    sizePctOfImageWidth: logoSizePct, opacityPct: logoOpacity, corner: 'bottom-right',
    resizedPx: logoW, offset: { x: logoX, y: logoY },
    bytes: { logo: logo.length, watermarked: watermarkedLogo.length },
    centre: { at: logoCentre, before: srcR.px(logoCentre.x, logoCentre.y), after: logoR.px(logoCentre.x, logoCentre.y) },
    expectedTealAt50OverGround: [14, 124, 123].map((c, i) => Math.round(c * 0.5 + [35, 45, 58][i] * 0.5)),
    unchangedOppositeCorner_10_10: [srcR.px(10, 10), logoR.px(10, 10)],
  },
};
await writeFile(`${outProbe}measurements.json`, JSON.stringify(measurements, null, 2));
console.log(JSON.stringify(measurements, null, 2));
for (const [name, buf] of Object.entries({ source, watermarkedText, watermarkedLogo })) {
  const m = await sharp(buf).metadata();
  console.log(name, buf.length, 'bytes', m.format, m.width + 'x' + m.height);
}
