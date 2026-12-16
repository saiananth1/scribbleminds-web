import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Probe for svg-to-png. The shipped code path is NOT Magick SVG decode:
// src/tools/image/process-image.ts rasterizeSvg() parses the XML, computes the raster size
// itself (per side: width/height attribute, else that side's viewBox dimension), rewrites the
// root width/height to those px values, renders via browser Image+canvas, then hands the
// canvas PNG to the Magick worker as from:'png' (readImages png mirror + optional Lanczos
// resize + PNG write; prepareOutput for png is a no-op in image-codecs.ts).
// This probe mirrors (1) the size computation exactly (ported below), (2) rendering with
// sharp/librsvg at the computed size (the browser uses its own engine instead — flat fills
// must match exactly; AA edges and text glyphs may differ), (3) the Magick PNG stage.
// Byte lengths quoted are probe-stage values; the live browser canvas stage can differ by a
// pixel in the semi-transparent band (premultiplied rounding), which can change byte counts.

const MAX_DIM = 4096, MAX_PX = 12_500_000;

// --- exact port of process-image.ts lines 24-33 (size choice + caps) ---
function mirrorSize(attrs) {
  const viewBox = attrs.viewBox?.trim().split(/[\s,]+/).map(Number);
  const length = (name, viewBoxIndex) => {
    const value = attrs[name]?.trim();
    if (!value || /^\d+(?:\.\d+)?%$/.test(value)) return viewBox?.[viewBoxIndex];
    return /^\d+(?:\.\d+)?(?:px)?$/.test(value) ? parseFloat(value) : undefined;
  };
  const width = Math.round(length('width', 2) ?? 0);
  const height = Math.round(length('height', 3) ?? 0);
  if (!width || !height || width < 0 || height < 0) return { error: 'invalid' };
  if (width > MAX_DIM || height > MAX_DIM || width * height > MAX_PX) return { error: 'dimensions' };
  return { width, height };
}

function rootAttrs(svg) {
  const m = svg.match(/<svg\b([^>]*)>/);
  const attrs = {};
  for (const a of (m?.[1] ?? '').matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)) attrs[a[1]] = a[2];
  return attrs;
}

// Mirror the code mutation (lines 36-39): force root width/height attrs to computed px.
function rewriteSize(svg, w, h) {
  return svg.replace(/<svg\b([^>]*)>/, (all, inner) => {
    const clean = inner.replace(/\swidth\s*=\s*"[^"]*"/, '').replace(/\sheight\s*=\s*"[^"]*"/, '');
    return `<svg${clean} width="${w}" height="${h}">`;
  });
}

const fx = (name) => fileURLToPath(new URL(`../../tests/fixtures/examples/svg-to-png/${name}`, import.meta.url));
const bandsBody = `<rect x="0" y="0" width="16" height="32" fill="rgb(220,36,34)"/><rect x="16" y="0" width="16" height="32" fill="rgb(34,84,220)"/><rect x="32" y="0" width="16" height="32" fill="rgb(36,180,90)" fill-opacity="0.5"/>`;
const vb = (attrs) => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${bandsBody}</svg>`;

const cases = [
  { label: 'fixture bands-viewbox.svg (viewBox only)', svg: await readFile(fx('bands-viewbox.svg'), 'utf8') },
  { label: 'fixture bands-attrs.svg (width+height win)', svg: await readFile(fx('bands-attrs.svg'), 'utf8') },
  { label: 'fixture bands-percent.svg (100% -> viewBox)', svg: await readFile(fx('bands-percent.svg'), 'utf8') },
  { label: 'fixture width-only.svg (width attr, height from viewBox)', svg: await readFile(fx('width-only.svg'), 'utf8') },
  { label: 'fixture text.svg (viewBox only)', svg: await readFile(fx('text.svg'), 'utf8') },
  { label: 'fixture external.svg (viewBox only, https image)', svg: await readFile(fx('external.svg'), 'utf8') },
  { label: 'variant px-suffixed attrs 48px/16px over viewBox 64x32', svg: vb('width="48px" height="16px" viewBox="0 0 64 32"') },
  { label: 'variant fractional attrs 47.6/15.4', svg: vb('width="47.6" height="15.4" viewBox="0 0 64 32"') },
  { label: 'variant em units 3em/2em with viewBox', svg: vb('width="3em" height="2em" viewBox="0 0 64 32"') },
  { label: 'variant fractional viewBox 64.4x32.6', svg: vb('viewBox="0 0 64.4 32.6"') },
  { label: 'variant no size at all', svg: vb('') },
  { label: 'variant width-only, no viewBox', svg: vb('width="48"') },
  { label: 'variant zero width attr', svg: vb('width="0" height="16" viewBox="0 0 64 32"') },
  { label: 'variant oversize width attr 4097', svg: vb('width="4097" height="4" viewBox="0 0 64 32"') },
  { label: 'variant oversize viewBox 5000x4 only', svg: vb('viewBox="0 0 5000 4"') },
  { label: 'variant megapixel cap 4096x4096 attrs', svg: vb('width="4096" height="4096" viewBox="0 0 64 32"') },
];

console.log('=== DIMS TABLE (mirror of process-image.ts rasterizeSvg size logic) ===');
for (const c of cases) {
  const attrs = rootAttrs(c.svg);
  const r = mirrorSize(attrs);
  c.attrs = attrs; c.size = r;
  console.log(`${c.label}\n  attrs=${JSON.stringify(attrs)} -> ${r.error ? `REFUSED (${r.error})` : `${r.width}x${r.height}`}`);
}

// --- Magick stage mirror (image-codecs.ts readImages('png') + convert to png) ---
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('\nmagick wasm x86 init OK, bytes', wasm.length);

function magickConvert(pngBytes, typedWidth) {
  const bytes = new Uint8Array(pngBytes);
  const settings = new MagickReadSettings({ format: MagickFormat.Png, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
    } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
    image.resetPage(); image.strip(); image.depth = 8;
  }
  const image = images[0];
  if (typedWidth !== undefined) {
    const scale = Math.min(typedWidth / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
  }
  let out; image.write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); });
  images.dispose();
  return out;
}

async function px(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * info.channels;
  return [...data.subarray(o, o + 4)];
}
async function dims(buffer) {
  const m = await sharp(buffer).metadata();
  return `${m.format} ${m.width}x${m.height} hasAlpha=${m.hasAlpha} profile=${m.hasProfile}`;
}
async function darkCount(buffer) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let n = 0;
  for (let y = 2; y < 30; y++) for (let x = 4; x < 44; x++) {
    const o = (y * info.width + x) * info.channels;
    if (data[o + 3] > 200 && data[o] < 128 && data[o + 1] < 128 && data[o + 2] < 128) n++;
  }
  return n;
}

const samples = {
  'bands-viewbox.svg': [[8, 16], [24, 16], [40, 16], [56, 16], [15, 16], [16, 16]],
  'bands-attrs.svg': [[4, 8], [12, 8], [20, 8], [28, 8]],
  'bands-percent.svg': [[8, 16], [24, 16], [40, 16], [56, 16]],
  'width-only.svg': [[6, 16], [18, 16], [30, 16], [42, 16], [24, 2], [0, 0]],
  'external.svg': [[8, 16], [56, 16], [40, 16]],
};
const renderPts = {
  'bands-viewbox.svg': [8, 16], 'bands-attrs.svg': [4, 8], 'bands-percent.svg': [8, 16],
  'width-only.svg': [6, 16], 'text.svg': null, 'external.svg': [8, 16],
};

console.log('\n=== RENDER + MAGICK STAGE PER FIXTURE ===');
for (const c of cases.slice(0, 6)) {
  const name = c.label.split(' ')[1];
  const { width: w, height: h } = c.size;
  const rewritten = rewriteSize(c.svg, w, h);
  const raster = await sharp(Buffer.from(rewritten)).png().toBuffer(); // librsvg at computed px (browser canvas instead, live)
  const fin = magickConvert(raster);
  console.log(`\n-- ${name}: computed ${w}x${h}`);
  console.log(`   librsvg raster: ${raster.length} B, ${await dims(raster)}`);
  console.log(`   magick PNG out: ${fin.length} B, ${await dims(fin)}`);
  if (name === 'text.svg') {
    console.log(`   dark glyph pixels in x4..44,y2..30 (librsvg): ${await darkCount(raster)}; (magick): ${await darkCount(fin)}`);
    console.log(`   corner (2,2) librsvg=${await px(raster, 2, 2)} magick=${await px(fin, 2, 2)}`);
  } else {
    for (const [x, y] of (samples[name] ?? [])) {
      console.log(`   pixel ${x},${y}: librsvg=${await px(raster, x, y)} magick=${await px(fin, x, y)}`);
    }
  }
  if (name === 'bands-viewbox.svg') {
    const fitted = magickConvert(raster, 32);
    console.log(`   typed Width=32: magick PNG ${fitted.length} B, ${await dims(fitted)}`);
    for (const [x, y] of [[4, 8], [12, 8], [20, 8], [28, 8]]) console.log(`   fitted pixel ${x},${y}: ${await px(fitted, x, y)}`);
  }
}
console.log('\ndone');
