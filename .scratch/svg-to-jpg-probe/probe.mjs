import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, MagickColors, AlphaAction } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// EQUIVALENCE LIMITS (read first):
// Browser path (src/tools/image/process-image.ts rasterizeSvg): DOMParser -> compute
// width/height from width/height attrs or viewBox -> set root width/height -> browser
// Image decode -> canvas drawImage at that size -> canvas.toBlob PNG -> worker reads
// that PNG with Magick (image-codecs.ts readImages, format PNG) -> JPG branch.
// Node cannot run that canvas stage. This probe mirrors (a) the size arithmetic exactly
// by reimplementing length()/rounding/caps from the code below, and (b) the Magick
// PNG->JPG stage with the repo Magick WASM x86 build. The rasterizer used for (between)
// is sharp/librsvg at the mirrored size, NOT Chromium canvas: flat rect interiors and
// the transparent region transfer, but anti-aliased edges, semi-transparent alpha
// rounding (127 vs 128), and text glyph shapes/fonts can differ. The Playwright spec
// (tests/svg-to-jpg-landing.spec.ts) is authoritative for the browser stage.

const maxDimension = 4096, maxPixels = 12_500_000;
function attrsOf(xml) {
  const m = xml.match(/<svg\b([^>]*)>/i); if (!m) return null;
  const out = {};
  for (const a of m[1].matchAll(/([\w:-]+)\s*=\s*("[^"]*"|'[^']*')/g)) out[a[1]] = a[2].slice(1, -1);
  return out;
}
function mirrorDims(xml) { // mirror of rasterizeSvg lines 24-33
  const root = attrsOf(xml); if (!root) return { status: 'invalid (no <svg> root match)' };
  const viewBox = root.viewBox?.trim().split(/[\s,]+/).map(Number);
  const length = (name, idx) => {
    const value = root[name]?.trim();
    if (!value || /^\d+(?:\.\d+)?%$/.test(value)) return viewBox?.[idx];
    return /^\d+(?:\.\d+)?(?:px)?$/.test(value) ? parseFloat(value) : undefined;
  };
  const width = Math.round(length('width', 2) ?? 0);
  const height = Math.round(length('height', 3) ?? 0);
  if (!width || !height || width < 0 || height < 0) return { status: 'invalid', width, height };
  if (width > maxDimension || height > maxDimension || width * height > maxPixels) return { status: 'dimensions', width, height };
  return { status: 'ok', width, height };
}
function mirrorRemote(xml) { // mirror of hasRemoteAssets
  const scrubbed = xml.replace(/<!--[\s\S]*?-->/g, '').replace(/\sxmlns(?::[\w-]+)?\s*=\s*("[^"]*"|'[^']*')/g, '');
  return /https?:\/\//i.test(scrubbed) || /\bhref\s*=\s*("|')(?!data:|#)/i.test(scrubbed) || /url\(\s*("|')?(?!data:|#)/i.test(scrubbed) || /@import\b/i.test(scrubbed);
}

const fixturesDir = new URL('../../tests/fixtures/examples/svg-to-jpg/', import.meta.url);
const bands = await readFile(new URL('bands.svg', fixturesDir));
const sized = await readFile(new URL('sized.svg', fixturesDir));
const textSvg = await readFile(new URL('text.svg', fixturesDir));
console.log(`fixture bytes bands.svg=${bands.length} sized.svg=${sized.length} text.svg=${textSvg.length}`);

async function px(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * info.channels;
  return [...data.subarray(o, o + 4)];
}
async function samples(label, buffer, points) {
  const meta = await sharp(buffer).metadata();
  console.log(`${label} meta`, JSON.stringify({ format: meta.format, width: meta.width, height: meta.height, channels: meta.channels, hasAlpha: meta.hasAlpha, space: meta.space, samplingFactor: meta.samplingFactor, progressive: meta.progressive }));
  for (const [x, y] of points) console.log(`  ${label} (${x},${y})`, await px(buffer, x, y));
  return meta;
}
function jpegMarkers(buf) {
  const out = []; let i = 2;
  while (i + 4 <= buf.length) { if (buf[i] !== 0xff) { i++; continue; } const m = buf[i + 1]; const len = buf.readUInt16BE(i + 2);
    if (m === 0xc0 || m === 0xc1 || m === 0xc2) { const h = buf.readUInt16BE(i + 5); const w = buf.readUInt16BE(i + 7); const comps = buf[i + 9]; const samp = []; for (let c = 0; c < comps; c++) samp.push(`id${buf[i + 10 + c * 3]}=0x${buf[i + 11 + c * 3].toString(16).padStart(2, '0')}`); out.push(`SOF${m - 0xc0} ${w}x${h} prec${buf[i + 4]} comps${comps} sampling=${samp.join(',')}`); }
    if (m === 0xda) break; i += 2 + len; }
  return out.join('; ') || '(none)';
}

const wasmPath = fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url));
await initializeImageMagick(new Uint8Array(await readFile(wasmPath)));
console.log('magick x86 init OK');

function mirrorReadPng(bytes, label) { // mirror of readImages(bytes,'png')
  const settings = new MagickReadSettings({ format: MagickFormat.Png, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(`${label} PING len=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} colorSpace=${images[0].colorSpace} profiles=${JSON.stringify(images[0].profileNames)} hasAlpha=${images[0].hasAlpha}`);
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) { const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0)); image.transformColorSpace(new ColorProfile(profile)); console.log(`${label} ICC->sRGB`); }
    else if (image.colorSpace !== ColorSpace.sRGB) { image.colorSpace = ColorSpace.sRGB; console.log(`${label} colorSpace set sRGB`); }
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(`${label} READ ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} profiles=${JSON.stringify(image.profileNames)}`);
  }
  return images;
}
function writeFmt(images, fmt) { let out; images[0].write(fmt, (b) => { out = Uint8Array.from(b); }); return Buffer.from(out); }
function jpgBranch(images, quality) { const im = images[0]; im.backgroundColor = MagickColors.White; im.alpha(AlphaAction.Remove); im.quality = quality ?? 92; }
function resizeMirror(images, w, h) { // mirror resizeConversion fit-inside, Lanczos
  if (w === undefined && h === undefined) return;
  const scale = Math.min(w === undefined ? Infinity : w / images[0].width, h === undefined ? Infinity : h / images[0].height);
  const tw = Math.max(1, Math.round(images[0].width * scale)), th = Math.max(1, Math.round(images[0].height * scale));
  images[0].resize(new MagickGeometry(tw, th), FilterType.Lanczos); images[0].resetPage();
  console.log(`  resize -> ${tw}x${th}`);
}
async function magickJpg(pngBytes, label, { width, height, quality } = {}) {
  const images = mirrorReadPng(pngBytes, label);
  resizeMirror(images, width, height);
  jpgBranch(images, quality);
  const jpg = writeFmt(images, MagickFormat.Jpeg);
  console.log(` ${label} JPG bytes=${jpg.length} soi=${jpg[0].toString(16)}${jpg[1].toString(16)} markers: ${jpegMarkers(jpg)}`);
  images.dispose();
  return jpg;
}
async function rasterize(xmlBuf, dims, label) {
  const pre = await sharp(xmlBuf).metadata();
  console.log(`${label} sharp/librsvg intrinsic ${pre.width}x${pre.height} format=${pre.format} density=${pre.density}`);
  const png = await sharp(xmlBuf).resize({ width: dims.width, height: dims.height, fit: 'fill' }).png().toBuffer();
  await writeFile(fileURLToPath(new URL(`./${label}-raster.png`, import.meta.url)), png);
  console.log(`${label} raster PNG bytes=${png.length} dims=${dims.width}x${dims.height}`);
  return png;
}

// ---- size-mirror table (including rejected forms)
console.log('\n=== mirrorDims table ===');
const sizeCases = [
  ['bands viewBox-only', bands.toString()],
  ['sized declared 48x24 viewBox 24x12', sized.toString()],
  ['percent 100%/100% viewBox 64x32', '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 64 32"></svg>'],
  ['one side missing: height=48 viewBox 64x32', '<svg xmlns="http://www.w3.org/2000/svg" height="48" viewBox="0 0 64 32"></svg>'],
  ['fractional 48.6 x 23.4', '<svg xmlns="http://www.w3.org/2000/svg" width="48.6" height="23.4" viewBox="0 0 24 12"></svg>'],
  ['px suffix 48px x 24px', '<svg xmlns="http://www.w3.org/2000/svg" width="48px" height="24px" viewBox="0 0 24 12"></svg>'],
  ['unit 2in (no px/%)', '<svg xmlns="http://www.w3.org/2000/svg" width="2in" height="24" viewBox="0 0 24 12"></svg>'],
  ['no size, no viewBox', '<svg xmlns="http://www.w3.org/2000/svg"><rect width="8" height="8"/></svg>'],
  ['viewBox 5000x4 only', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5000 4"></svg>'],
  ['declared 4097x4', '<svg xmlns="http://www.w3.org/2000/svg" width="4097" height="4" viewBox="0 0 8 8"></svg>'],
  ['4096x4096 (>12.5MP)', '<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="4096" viewBox="0 0 8 8"></svg>'],
];
for (const [label, xml] of sizeCases) console.log(` ${label}:`, JSON.stringify(mirrorDims(xml)));

console.log('\n=== remote-assets mirror ===');
for (const [label, xml] of [
  ['bands plain', bands.toString()],
  ['https image href', '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><image href="https://example.com/x.png"/></svg>'],
  ['data href', '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><image href="data:image/png;base64,AAAA"/></svg>'],
  ['https only in comment', '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><!-- https://example.com/ --></svg>'],
  ['@import in style', '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><style>@import url(x.css);</style></svg>'],
]) console.log(` ${label}: remote=${mirrorRemote(xml)}`);
console.log(' DOCTYPE/ENTITY gate (regex in code):', /<!DOCTYPE|<!ENTITY/i.test('<!DOCTYPE svg><svg/>'), '/ animate removal is DOM querySelectorAll in code (not probed here)');

// ---- bands: viewBox-only 64x32
console.log('\n=== bands.svg (viewBox-only) ===');
const bd = mirrorDims(bands.toString()); console.log('dims', bd);
const bandsPng = await rasterize(bands, bd, 'bands');
await samples('bands rasterPNG', bandsPng, [[8, 16], [24, 16], [40, 16], [56, 16], [2, 2], [62, 30]]);
const semiA = (await px(bandsPng, 40, 16))[3];
console.log('semi expected over white at raster alpha', semiA, [36, 180, 90].map((c) => Math.round(c * semiA / 255 + 255 * (255 - semiA) / 255)));
const bandsJpg = await magickJpg(bandsPng, 'bands-q92');
await writeFile(fileURLToPath(new URL('./bands-q92.jpg', import.meta.url)), bandsJpg);
await samples('bands JPG92', bandsJpg, [[8, 16], [24, 16], [40, 16], [56, 16], [2, 2]]);
const bandsW32 = await magickJpg(bandsPng, 'bands-w32-q92', { width: 32 });
await samples('bands W32 JPG92', bandsW32, [[4, 8], [12, 8], [20, 8], [28, 8]]);
const bandsQ75 = await magickJpg(bandsPng, 'bands-q75', { quality: 75 });
await samples('bands JPG75', bandsQ75, [[8, 16], [24, 16], [40, 16], [56, 16]]);
const bandsW128 = await magickJpg(bandsPng, 'bands-w128-q92', { width: 128 });
await samples('bands W128(upscale raster) JPG92', bandsW128, [[16, 32], [80, 32], [112, 32]]);

// ---- sized: declared wins over viewBox
console.log('\n=== sized.svg (declared 48x24, viewBox 24x12) ===');
const sd = mirrorDims(sized.toString()); console.log('dims', sd);
const sizedPng = await rasterize(sized, sd, 'sized');
await samples('sized rasterPNG', sizedPng, [[8, 12], [24, 12], [40, 12]]);
const sizedJpg = await magickJpg(sizedPng, 'sized-q92');
await writeFile(fileURLToPath(new URL('./sized-q92.jpg', import.meta.url)), sizedJpg);
await samples('sized JPG92', sizedJpg, [[8, 12], [24, 12], [40, 12], [2, 2]]);

// ---- text glyph observation
console.log('\n=== text.svg ===');
const td = mirrorDims(textSvg.toString()); console.log('dims', td);
const textPng = await rasterize(textSvg, td, 'text');
async function darkCount(buffer, label) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let n = 0, minX = 1e9, maxX = -1, minY = 1e9, maxY = -1;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) { const o = (y * info.width + x) * info.channels; if (data[o] < 80 && data[o + 1] < 80 && data[o + 2] < 80) { n++; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); } }
  console.log(` ${label} dark(<80) pixels=${n} bbox x${minX}-${maxX} y${minY}-${maxY}`);
  return n;
}
await samples('text rasterPNG', textPng, [[2, 2], [62, 30]]);
await darkCount(textPng, 'text rasterPNG');
const textJpg = await magickJpg(textPng, 'text-q92');
await samples('text JPG92', textJpg, [[2, 2], [62, 30]]);
await darkCount(textJpg, 'text JPG92');
console.log('\ndone');
