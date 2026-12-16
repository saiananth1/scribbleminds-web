import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for gif->avif:
// identify: 'GIF89a'/'GIF87a' prefix -> 'gif' (line 162).
// readImages(bytes,'gif'): animated=true => MagickReadSettings{format:Gif, frameCount:undefined};
//   ping -> validateFrames(animated) -> read -> validateFrames -> coalesce() if >1 -> per image:
//   autoOrient(); icc? transform to sRGB profile : colorSpace!=sRGB? set sRGB; resetPage(); strip(); depth=8.
// validateFrames: >48 frames -> dimensions; checkDimensions per frame (4096/side, 12.5MP),
//   canvas from page geometry; animated: canvasW*canvasH*frames > 12,000,000 -> dimensions.
// convert(images,'avif',fields): images.length===1 OR to!=='gif'&&to!=='webp' -> still branch:
//   resizeConversion(images[0],fields); encode(images[0],'avif',quality):
//   prepareOutput avif: image.quality = quality ?? 85 (no lossless, no speed); image.write(MagickFormat.Avif)
//   verifyOutput: identify(bytes)==='avif' (ftyp brands: 'avis' anywhere -> sequence error; 'avif' -> avif).
// Equivalence limits: Node uses repo x86 magick.wasm bytes via initializeImageMagick (as avif-to-gif probe);
//   sharp only CREATES gif fixtures and decodes/measures outputs in Node, never the browser path.
//   Byte equality in-browser is asserted (or not) by tests/gif-to-avif-landing.spec.ts.

const here = fileURLToPath(new URL('./', import.meta.url));
const fxDir = fileURLToPath(new URL('../../tests/fixtures/examples/gif-to-avif/', import.meta.url));
await mkdir(fxDir, { recursive: true });

const W = 64, H = 32;
function pxFrom(data, info, x, y) { const o = (y * info.width + x) * info.channels; return [...data.subarray(o, o + 4)]; }

// Design intent
// static.gif (1 frame, 64x32): left half opaque 220,36,34; top-right quarter transparent (0,0,0,0);
//   bottom-right quarter opaque 32,120,208. GIF -> single transparent palette index (binary alpha).
// animated.gif (2 frames, 64x32 each, delay 100ms): frame 0 = same zones as static;
//   frame 1 = solid opaque 36,180,90 everywhere. If only first frame exported, output has red/blue/transparent, no green.
function staticRaw() {
  const raw = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    if (x < 32) { raw[o] = 220; raw[o + 1] = 36; raw[o + 2] = 34; raw[o + 3] = 255; }
    else if (y < 16) { raw[o] = 0; raw[o + 1] = 0; raw[o + 2] = 0; raw[o + 3] = 0; }
    else { raw[o] = 32; raw[o + 1] = 120; raw[o + 2] = 208; raw[o + 3] = 255; }
  }
  return raw;
}

// 1) Deterministic fixtures via sharp GIF encoder (animated via input pageHeight stacking).
const staticGif = await sharp(staticRaw(), { raw: { width: W, height: H, channels: 4 } }).gif().toBuffer();
await writeFile(here + 'static.gif', staticGif);
console.log('static.gif bytes', staticGif.length, 'header', staticGif.subarray(0, 6).toString('ascii'));
console.log('static.gif sharp meta', JSON.stringify(await sharp(staticGif).metadata()));

const animRaw = Buffer.concat([staticRaw(), (() => {
  const raw = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { const o = i * 4; raw[o] = 36; raw[o + 1] = 180; raw[o + 2] = 90; raw[o + 3] = 255; }
  return raw;
})()]);
const animGif = await sharp(animRaw, { raw: { width: W, height: H * 2, channels: 4, pageHeight: H } })
  .gif({ delay: [100, 100] }).toBuffer();
await writeFile(here + 'animated.gif', animGif);
console.log('animated.gif bytes', animGif.length, 'header', animGif.subarray(0, 6).toString('ascii'));
console.log('animated.gif sharp meta', JSON.stringify(await sharp(animGif).metadata()));

// publish source fixtures (test assets only)
await writeFile(fxDir + 'static.gif', staticGif);
await writeFile(fxDir + 'animated.gif', animGif);
console.log('published fixtures to tests/fixtures/examples/gif-to-avif/');

// source decoded pixels per page
async function sourcePixels(label, bytes) {
  const meta = await sharp(bytes).metadata();
  console.log(label, 'pages', meta.pages, 'size', meta.width, 'x', meta.height, 'hasAlpha', meta.hasAlpha, 'isPalette', meta.isPalette);
  for (let page = 0; page < meta.pages; page++) {
    const d = await sharp(bytes, { page }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    console.log(`${label} page ${page} info`, JSON.stringify(d.info));
    for (const [x, y] of [[8, 16], [40, 8], [48, 24], [0, 0], [63, 31]]) console.log(`${label} page ${page} pixel ${x},${y}`, pxFrom(d.data, d.info, x, y));
  }
}
await sourcePixels('static src', staticGif);
await sourcePixels('animated src', animGif);

// 2) MagickWASM x86 mirror.
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86 bytes) OK');

const maxDimension = 4096, maxPixels = 12_500_000, maxFrames = 48, maxAnimationPixels = 12_000_000;
function checkDimensions(w, h) {
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || w > maxDimension || h > maxDimension || w * h > maxPixels) throw new Error('dimensions');
}
function validateFramesMirror(images, animated, label) {
  if (!images.length) throw new Error('invalid');
  if (images.length > maxFrames) throw new Error('dimensions');
  let cw = 0, ch = 0;
  for (const image of images) {
    const { width, height, page } = image;
    checkDimensions(width, height);
    cw = Math.max(cw, page.width, width + Math.max(0, page.x));
    ch = Math.max(ch, page.height, height + Math.max(0, page.y));
  }
  checkDimensions(cw, ch);
  if (animated && cw * ch * images.length > maxAnimationPixels) throw new Error('dimensions');
  console.log(label, 'validateFrames OK: frames', images.length, 'canvas', cw, 'x', ch, 'animationPixels', animated ? cw * ch * images.length : 'n/a');
}
function isoBrands(bytes) {
  const ascii = (o, s) => Buffer.from(bytes.subarray(o, o + s)).toString('ascii');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 16 || ascii(4, 4) !== 'ftyp') return undefined;
  const end = view.getUint32(0);
  if (end < 16 || end > Math.min(4096, bytes.length)) return undefined;
  const brands = [ascii(8, 4)];
  for (let off = 16; off + 4 <= end; off += 4) brands.push(ascii(off, 4));
  return brands;
}
function identifyMirror(bytes, label) {
  const ascii = (o, s) => Buffer.from(bytes.subarray(o, o + s)).toString('ascii');
  if (ascii(0, 6) === 'GIF89a' || ascii(0, 6) === 'GIF87a') return 'gif';
  const brands = isoBrands(bytes);
  if (brands) {
    console.log(label, 'ftyp brands', brands, 'major@8', brands[0]);
    if (brands.some(b => ['avis', 'hevc', 'hevx', 'msf1'].includes(b))) return 'sequence-THROW';
    if (brands.includes('avif')) return 'avif';
  }
  return undefined;
}
console.log('identify(static.gif)', identifyMirror(new Uint8Array(staticGif), 'static.gif'));
console.log('identify(animated.gif)', identifyMirror(new Uint8Array(animGif), 'animated.gif'));

function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Gif, frameCount: undefined });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(label, 'ping len', images.length);
  images.forEach ? null : null;
  for (let i = 0; i < images.length; i++) {
    const im = images[i];
    console.log(`${label} ping[${i}]`, im.width, 'x', im.height, 'page', JSON.stringify(im.page), 'depth', im.depth, 'colorSpace', String(im.colorSpace), 'profiles', im.profileNames, 'hasAlpha', im.hasAlpha);
  }
  validateFramesMirror(images, true, label + ' ping');
  images.read(bytes, settings);
  console.log(label, 'read len', images.length);
  validateFramesMirror(images, true, label + ' read');
  if (images.length > 1) {
    images.coalesce();
    console.log(label, 'after coalesce len', images.length);
    for (let i = 0; i < images.length; i++) {
      const im = images[i];
      console.log(`${label} coalesced[${i}]`, im.width, 'x', im.height, 'page', JSON.stringify(im.page), 'hasAlpha', im.hasAlpha);
    }
  }
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) console.log(label, 'icc present (transform branch would run)');
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(label, 'set sRGB from', String(image.colorSpace)); image.colorSpace = ColorSpace.sRGB; }
    image.resetPage(); image.strip(); image.depth = 8;
  }
  console.log(label, 'post-process [0]', images[0].width, 'x', images[0].height, 'depth', images[0].depth, 'hasAlpha', images[0].hasAlpha, 'colorSpace', String(images[0].colorSpace));
  return images;
}

function convertMirror(images, label, { widthField, heightField, quality }, outName) {
  // still branch (to==='avif'): resize images[0] only, encode images[0] only
  const image = images[0];
  if (widthField !== undefined || heightField !== undefined) {
    const scale = Math.min(widthField === undefined ? Infinity : widthField / image.width, heightField === undefined ? Infinity : heightField / image.height);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    if (!(tw === image.width && th === image.height)) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(label, 'resized images[0] to', tw, 'x', th);
  }
  image.quality = quality ?? 85;
  let out;
  image.write(MagickFormat.Avif, b => { out = Uint8Array.from(b); });
  const id = identifyMirror(out, label + ' output');
  console.log(label, 'output bytes', out.length, 'identifyMirror', id, '(verifyOutput passes iff avif)');
  return out;
}

async function describeAvif(bytes, label, srcBytes, srcPage) {
  console.log(label, 'bytes', bytes.length, 'ftyp', Buffer.from(bytes.subarray(4, 8)).toString('ascii'), 'major@8', Buffer.from(bytes.subarray(8, 12)).toString('ascii'));
  console.log(label, 'sharp meta', JSON.stringify(await sharp(bytes).metadata()));
  const out = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const src = await sharp(srcBytes, { page: srcPage }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'raw info', JSON.stringify(out.info), 'src info', JSON.stringify(src.info));
  for (const [x, y] of [[8, 16], [40, 8], [48, 24], [0, 0], [63, 31], [56, 8], [56, 24]]) {
    if (x < out.info.width && y < out.info.height) console.log(`${label} pixel ${x},${y}`, pxFrom(out.data, out.info, x, y), 'src', pxFrom(src.data, src.info, x, y));
  }
  // deviation: same dims only. Report opaque-only RGB max/mean, alpha max overall, and unique colours.
  if (out.info.width === src.info.width && out.info.height === src.info.height) {
    let maxRgb = 0, sumRgb = 0, nRgb = 0, maxA = 0; const seen = new Set();
    for (let i = 0; i < out.data.length; i += 4) {
      seen.add(`${out.data[i]},${out.data[i + 1]},${out.data[i + 2]},${out.data[i + 3]}`);
      const dA = Math.abs(out.data[i + 3] - src.data[i + 3]); if (dA > maxA) maxA = dA;
      if (src.data[i + 3] === 255) {
        for (let c = 0; c < 3; c++) { const d = Math.abs(out.data[i + c] - src.data[i + c]); if (d > maxRgb) maxRgb = d; sumRgb += d; nRgb++; }
      }
    }
    console.log(label, 'deviation vs src page', srcPage, ': opaque RGB max', maxRgb, 'mean', nRgb ? (sumRgb / nRgb).toFixed(3) : 'n/a', 'alpha max', maxA, 'unique RGBA', seen.size, [...seen].slice(0, 12));
  }
  return out;
}

// 3) Static defaults (quality blank -> 85)
{
  const images = readMirror(new Uint8Array(staticGif), 'STATIC');
  const out = convertMirror(images, 'STATIC default q85', {}, 'static-default.avif');
  await writeFile(here + 'static-default.avif', out);
  await writeFile(fxDir + 'static.avif', out); // probe output beside source fixture (test-only)
  await describeAvif(out, 'STATIC default q85', staticGif, 0);
  images.dispose();
}
// 4) Static quality 100 and 50 (no lossless branch in code) + width 32 fit
for (const q of [100, 50]) {
  const images = readMirror(new Uint8Array(staticGif), `STATIC q${q}`);
  const out = convertMirror(images, `STATIC q${q}`, { quality: q }, `static-q${q}.avif`);
  await writeFile(here + `static-q${q}.avif`, out);
  await describeAvif(out, `STATIC q${q}`, staticGif, 0);
  images.dispose();
}
{
  const images = readMirror(new Uint8Array(staticGif), 'STATIC w32');
  const out = convertMirror(images, 'STATIC w32', { widthField: 32 }, 'static-w32.avif');
  await writeFile(here + 'static-w32.avif', out);
  const meta = await sharp(out).metadata();
  console.log('STATIC w32 meta', JSON.stringify(meta), 'brand@8', Buffer.from(out.subarray(8, 12)).toString('ascii'));
  const d = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const [x, y] of [[4, 8], [20, 4], [24, 12]]) console.log(`STATIC w32 pixel ${x},${y}`, pxFrom(d.data, d.info, x, y));
  images.dispose();
}
// 5) Animated defaults: THE central question. Still branch writes images[0] only.
{
  const images = readMirror(new Uint8Array(animGif), 'ANIMATED');
  console.log('ANIMATED images.length before convert', images.length, '(convert still-branch condition: length===1 || to not in {gif,webp} -> writes images[0] only)');
  const out = convertMirror(images, 'ANIMATED default q85', {}, 'animated-default.avif');
  await writeFile(here + 'animated-default.avif', out);
  await writeFile(fxDir + 'animated.avif', out);
  await describeAvif(out, 'ANIMATED default q85 vs page0', animGif, 0);
  await describeAvif(out, 'ANIMATED default q85 vs page1', animGif, 1);
  images.dispose();
}
// 6) Refusal probe: non-GIF bytes named .gif fail identify (worker -> invalid message).
{
  const bad = new Uint8Array(Buffer.from('not a gif at all'));
  console.log('identify(bad bytes)', identifyMirror(bad, 'bad'));
  try {
    const settings = new MagickReadSettings({ format: MagickFormat.Gif, frameCount: undefined });
    const images = MagickImageCollection.create();
    images.ping(bad, settings); images.read(bad, settings);
    console.log('bad bytes unexpectedly read, len', images.length);
    images.dispose();
  } catch (e) { console.log('bad bytes Magick read threw:', String(e).slice(0, 200)); }
}
console.log('done');
