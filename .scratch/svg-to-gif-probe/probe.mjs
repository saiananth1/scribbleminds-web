import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors the svg->gif code path across BOTH stages:
// Stage 1 (browser, process-image.ts rasterizeSvg): text -> DOMParser root check ->
//   per-side size: length(name, vbIndex): missing or % => viewBox[idx]; /^\d+(\.\d+)?(px)?$/ => parseFloat;
//   anything else (em, mm, ...) => undefined. width=Math.round(length ?? 0); !w||!h||negative => invalid;
//   >4096/side or >12,500,000 px => dimensions. Then root width/height attrs+style forced to those px,
//   serialize, draw to canvas at w x h, toBlob PNG. Animation elements removed before serialize.
//   DOCTYPE/ENTITY => invalid. External refs merely flagged (svgRemote notice) - image context omits them.
// Stage 2 (worker, image-codecs.ts with from='png' after stage 1): identify(png)='png';
//   readImages: frameCount 1, ping+validateFrames(<=4096, <=12.5M), read, autoOrient, icc?transform:force sRGB,
//   resetPage, strip, depth 8. convert single-image: resizeConversion fit-inside Lanczos (int 1..4096),
//   encode -> prepareOutput(gif) has NO branch (jpg/avif/webp/tiff only) => default Magick GIF write;
//   verifyOutput identify(bytes)=='gif'.
// Equivalence limits: Node stage 1 uses sharp/librsvg raster at the forced size instead of Chromium
//   Image+canvas PNG (different antialiasing/font rendering possible; dims are code-forced, identical).
//   Stage 2 uses repo x86 magick.wasm (browser worker uses its own wasm build + ResourceLimits).
//   GIF byte counts/pixels below are probe measurements, asserted byte-exact for Chromium in the spec
//   only where the avif-to-gif precedent (same code path family) justifies it; text glyphs are
//   observed here in librsvg and NOT asserted pixel-exact in browser.

const OUT = fileURLToPath(new URL('.', import.meta.url));
const FIX = fileURLToPath(new URL('../../tests/fixtures/examples/svg-to-gif', import.meta.url));
await mkdir(FIX, { recursive: true });
const MAXD = 4096, MAXP = 12_500_000;

// ---- Stage-1 size mirror (verbatim logic from rasterizeSvg length()) ----
function sizeMirror(attrs) {
  const viewBox = attrs.viewBox?.trim().split(/[\s,]+/).map(Number);
  const length = (name, idx) => {
    const value = attrs[name]?.trim();
    if (!value || /^\d+(?:\.\d+)?%$/.test(value)) return viewBox?.[idx];
    return /^\d+(?:\.\d+)?(?:px)?$/.test(value) ? parseFloat(value) : undefined;
  };
  const width = Math.round(length('width', 2) ?? 0);
  const height = Math.round(length('height', 3) ?? 0);
  if (!width || !height || width < 0 || height < 0) return { error: 'invalid' };
  if (width > MAXD || height > MAXD || width * height > MAXP) return { error: 'dimensions' };
  return { width, height };
}
const CASES = [
  ['A viewBox-only 64x32', { viewBox: '0 0 64 32' }],
  ['B attrs 48x24, viewBox 96x48', { width: '48', height: '24', viewBox: '0 0 96 48' }],
  ['C percent 100%x100%, viewBox 40x20', { width: '100%', height: '100%', viewBox: '0 0 40 20' }],
  ['E width-only 32, viewBox 64x32', { width: '32', viewBox: '0 0 64 32' }],
  ['F px units 48px x 24px', { width: '48px', height: '24px', viewBox: '0 0 96 48' }],
  ['G fractional attrs 32.6 x 15.4', { width: '32.6', height: '15.4', viewBox: '0 0 64 32' }],
  ['H em width + viewBox', { width: '3em', height: '24', viewBox: '0 0 96 48' }],
  ['I no size at all', {}],
  ['J width only, no viewBox', { width: '32' }],
  ['K oversize side 5000', { width: '5000', height: '10', viewBox: '0 0 5000 10' }],
  ['L oversize area 4096x4096', { width: '4096', height: '4096' }],
  ['M viewBox-only oversize 5000x10', { viewBox: '0 0 5000 10' }],
  ['N percent one side, attr other', { width: '50%', height: '24', viewBox: '0 0 96 48' }],
];
for (const [name, attrs] of CASES) console.log(`SIZE ${name}: ${JSON.stringify(sizeMirror(attrs))}`);

// ---- Hand-written raster fixtures ----
const A_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><rect x="0" y="0" width="32" height="32" fill="#dc2422"/><rect x="32" y="16" width="32" height="16" fill="#2078d0" fill-opacity="0.5"/></svg>\n`;
const B_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="24" viewBox="0 0 96 48"><rect x="0" y="0" width="48" height="48" fill="#dc2422"/><rect x="48" y="24" width="48" height="24" fill="#2078d0" fill-opacity="0.5"/></svg>\n`;
const C_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 40 20"><rect x="0" y="0" width="20" height="20" fill="#dc2422"/><rect x="20" y="10" width="20" height="10" fill="#2078d0" fill-opacity="0.5"/></svg>\n`;
const E_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="32" viewBox="0 0 64 32"><rect x="0" y="0" width="64" height="32" fill="#dc2422"/></svg>\n`;
const T_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="32" viewBox="0 0 64 32"><text x="6" y="24" font-size="22" font-family="sans-serif" fill="#101010">Ag</text></svg>\n`;
const T_EMPTY = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="32" viewBox="0 0 64 32"></svg>\n`;

// Stage 1 mirror raster: code forces width/height attrs to computed px before serialize.
// Apply the same forcing, then rasterize with sharp/librsvg at that forced viewport.
function forceAttrs2(svg, w, h) {
  return svg.replace(/<svg([^>]*)>/, (_m, attrs) => `<svg${attrs.replace(/\swidth="[^"]*"/g, '').replace(/\sheight="[^"]*"/g, '')} width="${w}" height="${h}">`);
}
async function rasterMirror(svg, label) {
  const attrs = {};
  const m = svg.match(/<svg([^>]*)>/)[1];
  for (const mm of m.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[mm[1]] = mm[2];
  const size = sizeMirror(attrs);
  console.log(`${label} stage1 size: ${JSON.stringify(size)}`);
  if (size.error) return null;
  const forced = forceAttrs2(svg, size.width, size.height);
  const png = await sharp(Buffer.from(forced)).png().toBuffer();
  const meta = await sharp(png).metadata();
  console.log(`${label} stage1 PNG (librsvg): ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} bytes=${png.length}`);
  return { png, ...size };
}
async function rawInfo(buf) {
  const d = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { info: d.info, data: d.data, at: (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; } };
}

// ---- Stage 2: Magick WASM mirror of readImages('png') + convert to gif ----
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('wasm x86 bytes', wasm.length);

function readMirrorPng(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Png, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  const p = images[0];
  console.log(`${label} ping: ${p.width}x${p.height} depth=${p.depth} cs=${String(p.colorSpace)} profiles=[${p.profileNames}] hasAlpha=${p.hasAlpha}`);
  if (p.width < 1 || p.height < 1 || p.width > MAXD || p.height > MAXD || p.width * p.height > MAXP) throw new Error('dimensions');
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) console.log(`${label} icc present -> code transforms to sRGB (not exercised: none here)`);
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(`${label} cs ${String(image.colorSpace)} -> set sRGB`); image.colorSpace = ColorSpace.sRGB; }
    else console.log(`${label} already sRGB`);
    image.resetPage(); image.strip(); image.depth = 8;
  }
  return images;
}
function gifMirror(images, label, { width, height } = {}) {
  const image = images[0];
  if (width !== undefined || height !== undefined) {
    const scale = Math.min(width === undefined ? Infinity : width / image.width, height === undefined ? Infinity : height / image.height);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    if (tw !== image.width || th !== image.height) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(`${label} resized to ${tw}x${th}`);
  }
  // prepareOutput('gif'): NO branch in code. Default Magick GIF write, exactly as coded.
  let out; image.write(MagickFormat.Gif, (b) => { out = Uint8Array.from(b); });
  console.log(`${label} header=${Buffer.from(out.subarray(0, 6)).toString('ascii')}`);
  return out;
}
async function describeGif(bytes, label) {
  const buf = Buffer.from(bytes);
  const packed = buf[10];
  const gctEntries = (packed >> 7) & 1 ? 2 ** ((packed & 7) + 1) : 0;
  const palette = [];
  for (let i = 0; i < gctEntries; i++) palette.push([buf[13 + i * 3], buf[13 + i * 3 + 1], buf[13 + i * 3 + 2]]);
  const gces = [];
  for (let i = 0; i + 8 < buf.length; i++) if (buf[i] === 0x21 && buf[i + 1] === 0xf9) gces.push({ at: i, packed: buf[i + 3], delay: buf.readUInt16LE(i + 4), transIdx: buf[i + 6] });
  const meta = await sharp(buf).metadata();
  const d = await rawInfo(buf);
  const seen = new Map();
  for (let i = 0; i < d.data.length; i += 4) { const k = [...d.data.subarray(i, i + 4)].join(','); seen.set(k, (seen.get(k) || 0) + 1); }
  console.log(`${label} GIF bytes=${buf.length} header=${buf.subarray(0, 6).toString('ascii')} ${buf.readUInt16LE(6)}x${buf.readUInt16LE(8)} LSDpacked@10=0x${packed.toString(16).padStart(2, '0')} GCTentries=${gctEntries} GCEs=${JSON.stringify(gces)} sharp=${meta.format} ${meta.width}x${meta.height} pages=${meta.pages} hasAlpha=${meta.hasAlpha} isPalette=${meta.isPalette}`);
  console.log(`${label} GCT: ${palette.map((c) => c.join(',')).join(' | ')}`);
  console.log(`${label} unique RGBA (${seen.size}): ${[...seen.entries()].join(' ; ')}`);
  return { buf, meta, ...d, palette, gces };
}

async function runCase(svg, label, opts, publish) {
  const r = await rasterMirror(svg, label);
  if (!r) return null;
  const pre = await rawInfo(r.png);
  console.log(`${label} stage1 PNG pixels: (2,2)=[${pre.at(2, 2)}] (mid-right-top)=[${pre.at(Math.floor(r.width * 0.75), 2)}] (mid-right-bottom)=[${pre.at(Math.floor(r.width * 0.75), Math.floor(r.height * 0.75))}] centre=[${pre.at(Math.floor(r.width / 2), Math.floor(r.height / 2))}]`);
  const images = readMirrorPng(new Uint8Array(r.png), label);
  const gif = gifMirror(images, label, opts);
  const g = await describeGif(gif, label);
  console.log(`${label} GIF pixels: (2,2)=[${g.at(2, 2)}]`);
  if (publish) {
    await writeFile(fileURLToPath(new URL(`./${publish}.gif`, import.meta.url)), gif);
    await writeFile(`${FIX}/${publish}.gif`, gif);
    await writeFile(`${FIX}/${publish}.svg`, svg);
    console.log(`${label} published fixtures: ${publish}.svg (${Buffer.byteLength(svg)} bytes) + ${publish}.gif (${gif.length} bytes)`);
  }
  images.dispose();
  return g;
}

const PIX = {
  A: [[8, 16], [40, 8], [48, 24]],
};
{
  const g = await runCase(A_SVG, 'A-def', {}, 'shapes');
  for (const [x, y] of PIX.A) console.log(`A-def GIF pixel ${x},${y} = [${g.at(x, y)}]`);
  const g2 = await runCase(A_SVG, 'A-w32', { width: 32 });
  for (const [x, y] of [[4, 8], [20, 4], [24, 12]]) console.log(`A-w32 GIF pixel ${x},${y} = [${g2.at(x, y)}]`);
  const gb = await runCase(B_SVG, 'B-def', {}, null);
  for (const [x, y] of [[6, 12], [30, 6], [36, 18]]) console.log(`B-def GIF pixel ${x},${y} = [${gb.at(x, y)}]`);
  const gc = await runCase(C_SVG, 'C-def', {}, null);
  for (const [x, y] of [[5, 10], [25, 5], [30, 15]]) console.log(`C-def GIF pixel ${x},${y} = [${gc.at(x, y)}]`);
  const ge = await runCase(E_SVG, 'E-def', {}, null);
  // E: width=32 forced, height from viewBox=32 => 32x32 canvas; full-bleed 64x32 viewBox meet-scaled
  // => content 32x16 centred vertically: rows 8..23 opaque, rows 0..7 and 24..31 transparent.
  for (const [x, y] of [[16, 2], [16, 16], [16, 29]]) console.log(`E-def GIF pixel ${x},${y} = [${ge.at(x, y)}]`);
}
// Text glyph presence (observed in librsvg raster, NOT assumed; browser fonts may differ)
{
  const r = await rasterMirror(T_SVG, 'T-text');
  const d = await rawInfo(r.png);
  let dark = 0, partial = 0, total = 0;
  for (let i = 0; i < d.data.length; i += 4) { total++; if (d.data[i + 3] > 128) dark++; else if (d.data[i + 3] > 0) partial++; }
  console.log(`T-text stage1: dark(alpha>128)=${dark} partial-alpha=${partial} total=${total} sample dark pixel search:`);
  outer: for (let y = 0; y < d.info.height; y++) for (let x = 0; x < d.info.width; x++) if (d.at(x, y)[3] > 128) { console.log(` first opaque glyph pixel ${x},${y} = [${d.at(x, y)}]`); break outer; }
  const r0 = await rasterMirror(T_EMPTY, 'T-empty');
  const d0 = await rawInfo(r0.png);
  let nz = 0; for (let i = 3; i < d0.data.length; i += 4) if (d0.data[i] > 0) nz++;
  console.log(`T-empty control: non-transparent pixels=${nz}/${d0.info.width * d0.info.height}`);
  // through GIF as well
  const images = readMirrorPng(new Uint8Array(r.png), 'T-text');
  const gif = gifMirror(images, 'T-text');
  const g = await describeGif(gif, 'T-text');
  let darkG = 0; for (let i = 0; i < g.data.length; i += 4) if (g.data[i + 3] > 128) darkG++;
  console.log(`T-text GIF opaque pixels=${darkG}`);
  images.dispose();
}
// Refusal mirrors (stage-1 checks before any raster)
console.log(`REFUSE doctype: ${/<!DOCTYPE|<!ENTITY/i.test('<!DOCTYPE svg PUBLIC "x"><svg/>') ? "invalid (code regex hits)" : 'miss'}`);
console.log(`REFUSE bad bytes 'not an svg': DOMParser root not svg / parsererror => invalid (browser-only check, stated from code); sizeMirror on no attrs = ${JSON.stringify(sizeMirror({}))}`);
console.log('done');
