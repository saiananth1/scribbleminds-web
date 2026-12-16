import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors the ACTUAL svg->avif code path in this repo:
// 1) src/tools/image/process-image.ts rasterizeSvg() (main thread, NOT Magick):
//    - file.text(); reject /<!DOCTYPE|<!ENTITY/i
//    - DOMParser 'image/svg+xml'; root must be localName 'svg' in namespace
//      'http://www.w3.org/2000/svg' with no <parsererror>, else 'invalid'
//    - viewBox = attr.trim().split(/[\s,]+/).map(Number)
//    - length(name, idx): missing attr OR /^\d+(?:\.\d+)?%$/ -> viewBox[idx];
//      else /^\d+(?:\.\d+)?(?:px)?$/ -> parseFloat; else undefined
//    - width = round(length('width',2) ?? 0); height = round(length('height',3) ?? 0)
//    - !width||!height -> 'invalid'; >4096/side or >12_500_000 px -> 'dimensions'
//    - sets width/height attrs + style to computed px, REMOVES animate/animateMotion/
//      animateTransform/set elements, loads serialized SVG as an Image (image context),
//      drawImage onto canvas at exactly computed w x h, canvas.toBlob('image/png')
//    - hasRemoteAssets(original xml): scrub comments + xmlns attrs, then
//      /https?:\/\//i OR href not data:/# OR url( not data:/# OR @import -> notice
//      'Some linked images, fonts, or styles were omitted. ...' attached to output.
//    - identify() in image-codecs.ts has NO svg sniffing at all (no <?xml/<svg check);
//      SVG never reaches the worker: task rewritten to from:'png' with the raster PNG.
// 2) image-worker.ts + image-codecs.ts PNG path (from='png', basicInputs):
//    readImages: MagickReadSettings{format:Png, frameCount:1} (animated=false for png);
//    ping; validateFrames (1..4096/side, <=12_500_000); read; validateFrames;
//    per image autoOrient(); icc? transform to sRGB : non-sRGB -> set sRGB;
//    resetPage(); strip(); depth=8.  NO density/size setting anywhere for svg/png.
//    convert(): resizeConversion fit-inside Lanczos (blank keeps size);
//    prepareOutput(avif): image.quality = quality ?? 85 (no speed, no lossless branch);
//    write Avif + verifyOutput identify(bytes)==='avif' (ftyp brand).
// Equivalence limits: browser drawImage/Canvas PNG is replaced here by sharp/librsvg
// rasterizing the SVG rewritten with the computed width/height (exactly what the code
// sets before drawing). Font availability (text.svg) and exact anti-aliasing may differ
// between librsvg and a browser's SVG image renderer; dims follow the ported length()
// logic above regardless of renderer, and the PNG->AVIF leg uses the repo x86 magick.wasm
// bytes. Browser pixel agreement is asserted by tests/svg-to-avif-landing.spec.ts, not proven here.

const fixturesDir = fileURLToPath(new URL('../../tests/fixtures/examples/svg-to-avif/', import.meta.url));
const probeDir = fileURLToPath(new URL('.', import.meta.url));
await mkdir(fixturesDir, { recursive: true });

const BANDS = (vbW, vbH, bottomRight) => {
  const q = vbW / 4, hh = vbH / 2;
  return `
  <rect x="0" y="0" width="${q}" height="${vbH}" fill="rgb(220,36,34)"/>
  <rect x="${q}" y="0" width="${q}" height="${vbH}" fill="rgb(34,84,220)"/>
  <rect x="${2 * q}" y="0" width="${q}" height="${vbH}" fill="rgb(36,180,90)"/>
  <rect x="${3 * q}" y="0" width="${q}" height="${hh}" fill="rgb(240,200,40)"/>` +
    (bottomRight ? `\n  <rect x="${3 * q}" y="${hh}" width="${q}" height="${hh}" fill="rgb(30,30,34)"/>` : '');
};

const FIXTURES = {
  'viewbox.svg':
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32">${BANDS(64, 32, false)}
</svg>\n`,
  'sized.svg':
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="24" viewBox="0 0 96 48">${BANDS(96, 48, true)}
</svg>\n`,
  'widthonly.svg':
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" viewBox="0 0 64 32">${BANDS(64, 32, true)}
</svg>\n`,
  'text.svg':
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="32" viewBox="0 0 64 32">
  <rect x="0" y="0" width="64" height="32" fill="rgb(255,255,255)"/>
  <rect x="0" y="0" width="16" height="32" fill="rgb(220,36,34)"/>
  <text x="22" y="24" font-family="sans-serif" font-size="20" fill="rgb(0,0,0)">A</text>
</svg>\n`,
  'linked.svg':
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="32" viewBox="0 0 64 32">
  <rect x="0" y="0" width="64" height="32" fill="rgb(36,180,90)"/>
  <rect x="0" y="0" width="32" height="32" fill="rgb(220,36,34)"/>
  <image href="linked.png" x="32" y="0" width="32" height="32"/>
</svg>\n`,
};

for (const [name, xml] of Object.entries(FIXTURES)) {
  await writeFile(`${fixturesDir}${name}`, xml);
  await writeFile(`${probeDir}${name}`, xml);
  console.log(`fixture ${name} bytes=${Buffer.byteLength(xml)}`);
}

// ---------- rasterizeSvg size-logic mirror (process-image.ts lines 24-33) ----------
function svgTag(xml) {
  // Real code reads attributes from the root element only (root.getAttribute), never descendants.
  return xml.match(/<svg\b[^>]*>/)?.[0] ?? '';
}
function attr(xml, name) {
  const tag = svgTag(xml);
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`)) ?? tag.match(new RegExp(`\\b${name}\\s*=\\s*'([^']*)'`));
  return m?.[1] ?? null;
}
function computeSize(xml) {
  const vbRaw = attr(xml, 'viewBox');
  const viewBox = vbRaw?.trim().split(/[\s,]+/).map(Number);
  const length = (name, idx) => {
    const value = attr(xml, name)?.trim();
    if (!value || /^\d+(?:\.\d+)?%$/.test(value)) return viewBox?.[idx];
    return /^\d+(?:\.\d+)?(?:px)?$/.test(value) ? parseFloat(value) : undefined;
  };
  const width = Math.round(length('width', 2) ?? 0);
  const height = Math.round(length('height', 3) ?? 0);
  return { width, height, viewBox };
}
function hasRemoteAssetsMirror(xml) {
  const scrubbed = xml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\sxmlns(?::[\w-]+)?\s*=\s*("[^"]*"|'[^']*')/g, '');
  return /https?:\/\//i.test(scrubbed)
    || /\bhref\s*=\s*("|')(?!data:|#)/i.test(scrubbed)
    || /url\(\s*("|')?(?!data:|#)/i.test(scrubbed)
    || /@import\b/i.test(scrubbed);
}
// Rewrite like the code does (setAttribute width/height to computed px), then rasterize via librsvg.
function rewriteSize(xml, w, h) {
  // Code does root.setAttribute(...) — operate on the opening <svg> tag only.
  return xml.replace(/<svg\b[^>]*>/, (tag) => {
    let t = tag;
    const setAttr = (s, name, v) => {
      const re = new RegExp(`\\b${name}\\s*=\\s*"[^"]*"`);
      return re.test(s) ? s.replace(re, `${name}="${v}"`) : s.replace('<svg', `<svg ${name}="${v}"`);
    };
    t = setAttr(t, 'width', w);
    t = setAttr(t, 'height', h);
    return t;
  });
}

// ---------- refusal mirrors (code-order checks) ----------
for (const [label, xml] of [
  ['bad-bytes', 'not an svg file at all'],
  ['non-svg-xml', '<?xml version="1.0"?><note><to>x</to></note>'],
  ['svg-no-size-no-viewbox', '<svg xmlns="http://www.w3.org/2000/svg"><rect width="8" height="8"/></svg>'],
  ['doctype-svg', '<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"></svg>'],
  ['percent-width', '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="24" viewBox="0 0 64 32"></svg>'],
  ['em-width', '<svg xmlns="http://www.w3.org/2000/svg" width="4em" height="24" viewBox="0 0 64 32"></svg>'],
  ['oversize', '<svg xmlns="http://www.w3.org/2000/svg" width="5000" height="10"></svg>'],
]) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) { console.log(`refusal-mirror ${label}: rejected before parse -> invalid`); continue; }
  const isSvgRoot = /<svg[\s>]/.test(xml) && xml.includes('xmlns="http://www.w3.org/2000/svg"');
  if (!isSvgRoot) { console.log(`refusal-mirror ${label}: root is not svg in SVG namespace (or parsererror) -> invalid`); continue; }
  const s = computeSize(xml);
  console.log(`refusal-mirror ${label}: computed ${s.width}x${s.height} viewBox=${JSON.stringify(s.viewBox)} -> ${!s.width || !s.height ? 'invalid' : s.width > 4096 || s.height > 4096 || s.width * s.height > 12_500_000 ? 'dimensions' : 'accepted-size'}`);
}

// ---------- magick x86 ----------
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK, wasm bytes', wasm.length);

function readPngMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Png, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  const p = images[0];
  console.log(`${label} ping: len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${String(p.colorSpace)} profiles=[${p.profileNames}] hasAlpha=${p.hasAlpha}`);
  if (p.width < 1 || p.height < 1 || p.width > 4096 || p.height > 4096 || p.width * p.height > 12_500_000) throw new Error('dimensions');
  images.read(bytes, settings);
  for (const image of images) {
    const before = `${image.width}x${image.height}`;
    image.autoOrient();
    console.log(`${label} autoOrient: ${before} -> ${image.width}x${image.height}`);
    if (image.profileNames.includes('icc')) console.log(`${label} icc present: code transforms to sRGB profile`);
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(`${label} colorSpace ${String(image.colorSpace)} -> set sRGB`); image.colorSpace = ColorSpace.sRGB; }
    else console.log(`${label} already sRGB, no icc profile`);
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(`${label} after strip/depth8: ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha}`);
  }
  return images;
}

function convertMirror(images, label, { width, height, quality } = {}) {
  const image = images[0];
  if (width !== undefined || height !== undefined) {
    const scale = Math.min(width === undefined ? Infinity : width / image.width, height === undefined ? Infinity : height / image.height);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    console.log(`${label} resizeConversion fit-inside: scale=${scale} -> ${tw}x${th}`);
    if (tw !== image.width || th !== image.height) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
  }
  image.quality = quality ?? 85;
  let out;
  image.write(MagickFormat.Avif, (b) => { out = Uint8Array.from(b); });
  const brand = Buffer.from(out.subarray(8, 12)).toString('ascii');
  console.log(`${label} AVIF bytes=${out.length} brand@8=${brand} quality=${image.quality}`);
  return out;
}

async function describeAvif(bytes, label, rasterPx, rasterW, rasterH) {
  const meta = await sharp(bytes).metadata();
  console.log(`${label} sharp meta: format=${meta.format} mediaType=${meta.mediaType} ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} space=${meta.space} depth=${meta.depth}`);
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const o = (y * d.info.width + x) * d.info.channels; return [...d.data.subarray(o, o + 4)]; };
  if (rasterPx && d.info.width === rasterW && d.info.height === rasterH) {
    let maxRgb = 0, meanSum = 0, n = 0, maxA = 0;
    for (let y = 0; y < rasterH; y++) for (let x = 0; x < rasterW; x++) {
      const o = (y * rasterW + x) * 4;
      const src = [...rasterPx.subarray(o, o + 4)], got = px(x, y);
      maxA = Math.max(maxA, Math.abs(src[3] - got[3]));
      if (src[3] === 255) for (let c = 0; c < 3; c++) { const diff = Math.abs(src[c] - got[c]); if (diff > maxRgb) maxRgb = diff; meanSum += diff; n++; }
    }
    console.log(`${label} deviation vs decoded raster (opaque px, RGB): maxAbs=${maxRgb} meanAbs=${(meanSum / Math.max(n, 1)).toFixed(3)} maxAbsAlpha(all px)=${maxA}`);
  }
  return { meta, px, raw: d };
}

async function runCase(fixtureName, label, { width, height, quality, samples = [] } = {}) {
  const xml = FIXTURES[fixtureName];
  const crumb = computeSize(xml);
  console.log(`\nCASE ${label} fixture=${fixtureName} bytes=${Buffer.byteLength(xml)} computed=${crumb.width}x${crumb.height} viewBox=${JSON.stringify(crumb.viewBox)} hasRemoteAssets=${hasRemoteAssetsMirror(xml)}`);
  const rewritten = rewriteSize(xml, crumb.width, crumb.height);
  const png = await sharp(Buffer.from(rewritten)).png().toBuffer();
  const pmeta = await sharp(png).metadata();
  console.log(`${label} librsvg raster PNG: ${pmeta.width}x${pmeta.height} hasAlpha=${pmeta.hasAlpha} mediaType=${pmeta.mediaType} bytes=${png.length}`);
  const pd = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const ppx = (x, y) => { const o = (y * pd.info.width + x) * pd.info.channels; return [...pd.data.subarray(o, o + 4)]; };
  const images = readPngMirror(new Uint8Array(png), label);
  const avif = convertMirror(images, label, { width, height, quality });
  await writeFile(`${probeDir}${label}.avif`, avif);
  const resized = width !== undefined || height !== undefined;
  const r = await describeAvif(avif, label, resized ? null : pd.data, pd.info.width, pd.info.height);
  for (const [x, y] of samples) console.log(`${label} pixel ${x},${y} raster=[${ppx(x, y)}] avif=[${r.px(x, y)}]`);
  images.dispose();
  return { crumb, pngMeta: pmeta, pd, ppx, avif: r };
}

// A: viewBox-only, blanks
await runCase('viewbox.svg', 'A-viewbox-default', { samples: [[8, 16], [24, 16], [40, 16], [56, 8], [56, 24]] });
// B: width/height attrs win over viewBox size
await runCase('sized.svg', 'B-sized-default', { samples: [[6, 12], [18, 12], [30, 12], [42, 6], [42, 18]] });
// C: width only -> height from viewBox[3]; meet letterbox
await runCase('widthonly.svg', 'C-widthonly-default', { samples: [[6, 16], [18, 16], [30, 16], [42, 10], [42, 22], [6, 1]] });
// D: field resize on A raster
await runCase('viewbox.svg', 'D-viewbox-w32', { width: 32, samples: [[4, 8], [12, 8], [20, 8], [28, 4]] });
// E: quality 100
await runCase('viewbox.svg', 'E-viewbox-q100', { quality: 100, samples: [[8, 16], [24, 16], [56, 24]] });
// F: text
{
  const r = await runCase('text.svg', 'F-text-default', { samples: [[8, 16], [30, 16]] });
  const countDark = (data, w, h, ch) => {
    let n = 0;
    for (let y = 4; y < 28; y++) for (let x = 18; x < 42; x++) {
      const o = (y * w + x) * ch;
      if (data[o] < 80 && data[o + 1] < 80 && data[o + 2] < 80) n++;
    }
    return n;
  };
  console.log(`F-text dark glyph pixels (x18-41,y4-27, all channels<80): rasterPNG=${countDark(r.pd.data, r.pd.info.width, r.pd.info.height, r.pd.info.channels)} avif=${countDark(r.avif.raw.data, r.avif.raw.info.width, r.avif.raw.info.height, r.avif.raw.info.channels)}`);
  // darkest pixel in region from raster
  let best = [255, 0, 0];
  for (let y = 4; y < 28; y++) for (let x = 18; x < 42; x++) {
    const p = r.ppx(x, y);
    if (p[0] + p[1] + p[2] < best[0]) best = [p[0] + p[1] + p[2], x, y, p];
  }
  console.log(`F-text darkest raster pixel sum=${best[0]} at ${best[1]},${best[2]} = [${best[3]}]; avif same coord=[${r.avif.px(best[1], best[2])}]`);
}
// G: linked external image element omitted, stored artwork converts
await runCase('linked.svg', 'G-linked-default', { samples: [[8, 16], [56, 16]] });

console.log('\ndone');
