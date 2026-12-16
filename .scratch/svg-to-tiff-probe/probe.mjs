import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, CompressionMethod } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Probe mirrors the svg->tiff pipeline in two halves:
// Half 1 (sizing): src/tools/image/process-image.ts rasterizeSvg(), lines 24-33, replicated
//   exactly below (viewBox split on /[\s,]+/; per-side length(): missing or percentage ->
//   viewBox component; /^\d+(?:\.\d+)?(?:px)?$/ -> parseFloat; anything else -> undefined;
//   Math.round(length ?? 0); !width||!height -> invalid; >4096/side or >12.5MP -> dimensions).
//   Then the browser sets style width/height !important, strips animate* elements and draws
//   the SVG image to a canvas at width x height, exporting an intermediate PNG.
// Half 2 (Magick): src/tools/image/image-codecs.ts for the PNG intermediate (the worker task
//   is rewritten from 'svg' to 'png'): readImages format=Png frameCount=1, ping ->
//   validateFrames (4096/side, 12.5MP) -> read -> validate; autoOrient(); icc? transform to
//   sRGB : colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8. convert(): fit-inside
//   Lanczos resizeConversion (blank = no-op; optionalDimension 1..4096 else 'settings');
//   prepareOutput(tiff): CompressionMethod.Zip ONLY (no quality, no alpha removal);
//   verifyOutput requires identify(bytes)==='tiff' (Photometric 2).
// Equivalence limits: Node cannot run the browser canvas rasterizer, so Half 2 is fed
//   synthetic RGBA PNGs (built with sharp) carrying the pixels the canvas is expected to
//   produce for each hand-written fixture. This proves the Magick half (tags/dims/pixels
//   from PNG pixels) and the sizing arithmetic, but NOT the in-browser SVG rasterization
//   itself (anti-aliasing, premultiplied-alpha rounding on semi-transparent fills, font
//   substitution). The Playwright spec proves the browser half live. Browser Worker byte
//   equality is likewise not proven here; the spec asserts Chromium-strict byte lengths
//   only where the intermediate pixels are fully opaque/transparent (no premultiply risk).

const fixture = (name) => fileURLToPath(new URL(`../../tests/fixtures/examples/svg-to-tiff/${name}`, import.meta.url));

// ---------- Half 1: sizing mirror ----------
const maxDimension = 4096;
const maxPixels = 12_500_000;
function sizingMirror(attrs) {
  const viewBox = attrs.viewBox?.trim().split(/[\s,]+/).map(Number);
  const length = (name, viewBoxIndex) => {
    const value = attrs[name]?.trim();
    if (!value || /^\d+(?:\.\d+)?%$/.test(value)) return viewBox?.[viewBoxIndex];
    return /^\d+(?:\.\d+)?(?:px)?$/.test(value) ? parseFloat(value) : undefined;
  };
  const width = Math.round(length('width', 2) ?? 0);
  const height = Math.round(length('height', 3) ?? 0);
  if (!width || !height || width < 0 || height < 0) return { result: 'invalid', width, height };
  if (width > maxDimension || height > maxDimension || width * height > maxPixels) return { result: 'dimensions', width, height };
  return { result: 'ok', width, height };
}
console.log('=== Half 1: sizing mirror (process-image.ts rasterizeSvg) ===');
const sizingCases = [
  ['bands.svg attrs 64x32, viewBox 128x64', { width: '64', height: '32', viewBox: '0 0 128 64' }],
  ['viewbox.svg viewBox-only 48x24', { viewBox: '0 0 48 24' }],
  ['percent.svg 100%/100%, viewBox 40x20', { width: '100%', height: '100%', viewBox: '0 0 40 20' }],
  ['fractional.svg 32.6px x 16.4px, viewBox 100x100', { width: '32.6px', height: '16.4px', viewBox: '0 0 100 100' }],
  ['plain px suffix 64px x 32px', { width: '64px', height: '32px' }],
  ['width-only 64 + viewBox 48x24 (per-side fallback)', { width: '64', viewBox: '0 0 48 24' }],
  ['half rounding 32.5 x 16.5', { width: '32.5', height: '16.5' }],
  ['mm units 10mm x 10mm + viewBox 64x32', { width: '10mm', height: '10mm', viewBox: '0 0 64 32' }],
  ['em units 2em x 1em + viewBox 64x32', { width: '2em', height: '1em', viewBox: '0 0 64 32' }],
  ['no size, no viewBox', {}],
  ['percent without viewBox', { width: '100%', height: '100%' }],
  ['zero width 0 x 32', { width: '0', height: '32' }],
  ['over-cap side 4097 x 4', { width: '4097', height: '4' }],
  ['over-cap product 4096 x 4096', { width: '4096', height: '4096' }],
];
for (const [label, attrs] of sizingCases) {
  const r = sizingMirror(attrs);
  console.log(` sizing ${label} -> ${r.result} ${r.width}x${r.height}`);
}
for (const n of ['bands.svg', 'viewbox.svg', 'percent.svg', 'fractional.svg']) {
  const text = await readFile(fixture(n), 'utf8');
  const attr = (name) => text.match(new RegExp(`<svg[^>]*\\s${name}="([^"]*)"`))?.[1];
  const attrs = { width: attr('width'), height: attr('height'), viewBox: attr('viewBox') };
  console.log(` fixture ${n} bytes=${Buffer.byteLength(text)} attrs=${JSON.stringify(attrs)} sizing=${JSON.stringify(sizingMirror(attrs))}`);
  try {
    const meta = await sharp(Buffer.from(text)).png().toBuffer({ resolveWithObject: true });
    console.log(`  sharp(librsvg cross-check, log only) png ${meta.info.width}x${meta.info.height} ch=${meta.info.channels} bytes=${meta.data.length}`);
  } catch (e) { console.log('  sharp SVG cross-check failed (log only):', e.message); }
}

// ---------- Half 2: Magick PNG -> TIFF mirror ----------
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('\nmagick wasm x86 init OK bytes', wasm.length, 'CompressionMethod.Zip=', CompressionMethod.Zip);

function checkDimensionsMirror(w, h) {
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || w > 4096 || h > 4096 || w * h > 12_500_000) throw new Error('dimensions');
}
function surveyTiff(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  const tags = {};
  let next = view.getUint32(4, le); let pages = 0;
  while (next >= 8 && next + 2 <= bytes.length && pages < 10) {
    const count = view.getUint16(next, le); pages++;
    for (let e = next + 2; e < next + 2 + count * 12; e += 12) {
      const tag = view.getUint16(e, le), type = view.getUint16(e + 2, le), total = view.getUint32(e + 4, le);
      let val;
      if (type === 3) val = total <= 2 ? [view.getUint16(e + 8, le), view.getUint16(e + 10, le)].slice(0, total) : (() => { const at = view.getUint32(e + 8, le); const a = []; for (let i = 0; i < total; i++) a.push(view.getUint16(at + i * 2, le)); return a; })();
      else if (type === 4) val = [view.getUint32(e + 8, le)];
      else if (type === 1 || type === 7) val = [view.getUint8(e + 8)];
      else val = `type${type} total${total} raw@${view.getUint32(e + 8, le)}`;
      tags[tag] = val;
    }
    next = view.getUint32(next + 2 + count * 12, le);
    if (next === 0) break;
  }
  return { pages, tags, photometric: tags[262]?.[0], le };
}
function magickPngToTiff(pngBytes, { label, resizeWidth } = {}) {
  const settings = new MagickReadSettings({ format: MagickFormat.Png, frameCount: 1 });
  const images = MagickImageCollection.create();
  try {
    images.ping(new Uint8Array(pngBytes), settings);
    const p = images[0];
    console.log(`${label}: ping len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${p.colorSpace} hasAlpha=${p.hasAlpha} profiles=${JSON.stringify(p.profileNames)} format=${p.format}`);
    checkDimensionsMirror(p.width, p.height);
    images.read(new Uint8Array(pngBytes), settings);
    checkDimensionsMirror(images[0].width, images[0].height);
    for (const image of images) {
      image.autoOrient();
      if (image.profileNames.includes('icc')) {
        const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
        image.transformColorSpace(new ColorProfile(profile));
        console.log(`${label}: icc branch`);
      } else if (image.colorSpace !== ColorSpace.sRGB) { image.colorSpace = ColorSpace.sRGB; console.log(`${label}: set sRGB`); }
      image.resetPage(); image.strip(); image.depth = 8;
    }
    const image = images[0];
    console.log(`${label}: decoded ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha}`);
    if (resizeWidth !== undefined) {
      const scale = resizeWidth / image.width;
      const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
      image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
      console.log(`${label}: resize width=${resizeWidth} -> ${tw}x${th} Lanczos (resamples PNG intermediate)`);
    }
    image.settings.compression = CompressionMethod.Zip; // prepareOutput tiff branch
    console.log(`${label}: prepareOutput compression=${image.settings.compression} quality=${image.quality} hasAlpha=${image.hasAlpha}`);
    let out;
    image.write(MagickFormat.Tiff, (b) => {
      out = Uint8Array.from(b);
      const s = surveyTiff(out);
      if (s.photometric !== 2) throw new Error('encode'); // verifyOutput mirror: identify() needs Photometric RGB
    });
    return out;
  } finally { images.dispose(); }
}
async function samples(label, buffer, points) {
  const r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'raw info', JSON.stringify(r.info));
  const px = (x, y) => [...r.data.subarray((y * r.info.width + x) * r.info.channels, (y * r.info.width + x) * r.info.channels + 4)];
  for (const [x, y] of points) console.log(' ', label, `pixel ${x},${y}`, px(x, y));
  return r;
}
function report(label, tiff, points) {
  const s = surveyTiff(tiff);
  console.log(`${label} TIFF bytes=${tiff.length} header=${Buffer.from(tiff.subarray(0, 4)).toString('hex')} pages=${s.pages}`);
  console.log(` ${label} tags ${JSON.stringify({ w: s.tags[256], h: s.tags[257], bps: s.tags[258], comp: s.tags[259], photo: s.tags[262], spp: s.tags[277], strip: s.tags[279], predictor: s.tags[317], extra: s.tags[338] })}`);
  return s;
}
async function syntheticPng(width, height, fillPixel) {
  const raw = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [r, g, b, a] = fillPixel(x, y);
    const o = (y * width + x) * 4;
    raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
  }
  const png = await sharp(raw, { raw: { width, height, channels: 4 } }).png().toBuffer();
  return png;
}

// Expected canvas-output pixels per fixture (see fixture comments in the spec):
// bands 64x32 quarters: opaque red | green a=64 | purple a=191 | transparent(0,0,0,0)
const bandsPng = await syntheticPng(64, 32, (x) => x < 16 ? [220, 36, 34, 255] : x < 32 ? [36, 180, 90, 64] : x < 48 ? [120, 50, 160, 191] : [0, 0, 0, 0]);
console.log('\nbands synthetic PNG bytes', bandsPng.length);
const b1 = magickPngToTiff(bandsPng, { label: 'bands-blank' });
await writeFile(fileURLToPath(new URL('./bands-magick.tiff', import.meta.url)), b1);
report('bands-blank', b1);
console.log(' sharp meta', JSON.stringify(await sharp(b1).metadata()));
await samples('bands-blank-TIFF', b1, [[8, 16], [24, 16], [40, 16], [56, 16], [0, 0], [63, 31]]);

const b2 = magickPngToTiff(bandsPng, { label: 'bands-w32', resizeWidth: 32 });
await writeFile(fileURLToPath(new URL('./bands-magick-w32.tiff', import.meta.url)), b2);
report('bands-w32', b2);
await samples('bands-w32-TIFF', b2, [[4, 8], [12, 8], [20, 8], [28, 8]]);

const b3 = magickPngToTiff(bandsPng, { label: 'bands-w128-upscale', resizeWidth: 128 });
report('bands-w128', b3);
await samples('bands-w128-TIFF', b3, [[16, 32], [48, 32], [80, 32], [112, 32]]);

// viewbox-only 48x24 opaque halves (RGBA PNG, alpha all 255)
const viewboxPng = await syntheticPng(48, 24, (x) => x < 24 ? [220, 36, 34, 255] : [34, 84, 220, 255]);
console.log('\nviewbox synthetic PNG bytes', viewboxPng.length);
const v1 = magickPngToTiff(viewboxPng, { label: 'viewbox-blank' });
await writeFile(fileURLToPath(new URL('./viewbox-magick.tiff', import.meta.url)), v1);
report('viewbox-blank', v1);
console.log(' sharp meta', JSON.stringify(await sharp(v1).metadata()));
await samples('viewbox-blank-TIFF', v1, [[12, 12], [36, 12], [0, 0], [47, 23]]);

// percent 40x20 opaque halves
const percentPng = await syntheticPng(40, 20, (x) => x < 20 ? [36, 180, 90, 255] : [120, 50, 160, 255]);
const p1 = magickPngToTiff(percentPng, { label: 'percent-blank' });
await writeFile(fileURLToPath(new URL('./percent-magick.tiff', import.meta.url)), p1);
report('percent-blank', p1);
await samples('percent-blank-TIFF', p1, [[10, 10], [30, 10]]);

// fractional 33x16 uniform opaque blue
const fracPng = await syntheticPng(33, 16, () => [34, 84, 220, 255]);
const f1 = magickPngToTiff(fracPng, { label: 'fractional-blank' });
await writeFile(fileURLToPath(new URL('./fractional-magick.tiff', import.meta.url)), f1);
report('fractional-blank', f1);
await samples('fractional-blank-TIFF', f1, [[16, 8], [0, 0], [32, 15]]);

// Refusal mirrors (worker half): non-PNG bytes never reach readImages.
console.log('\nrefusals:');
console.log(' bad text bytes -> worker identify != png -> invalid (browser half: rasterizeSvg DOMParser/root check throws invalid before worker)');
console.log(' truncated SVG (unclosed) -> sizing mirror n/a; browser DOMParser parsererror -> invalid (code-read, not probed)');
try { magickPngToTiff(Buffer.from('not an svg, just text........'), { label: 'bad-bytes' }); console.log(' bad-bytes NO ERROR (unexpected)'); }
catch (e) { console.log(' bad-bytes Magick error:', e.message?.slice(0, 160)); }
console.log('\ndone');
