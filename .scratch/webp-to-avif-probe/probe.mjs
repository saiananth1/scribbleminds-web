import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for webp->avif (conversionDefinition('webp','avif')):
// identify(): ascii(0,4)==='RIFF' && ascii(8,4)==='WEBP' => 'webp' (line 161). No VP8/VP8L/VP8X/ANIM
//   chunk distinction in identify(); the pinned WebP decoder decides.
// worker (image-worker.ts): from !== expected('webp') => variantError(...) ?? 'invalid'.
// readImages(bytes,'webp'): animated=true => MagickReadSettings{format:WebP, frameCount:undefined};
//   ping -> validateFrames(animated) -> read -> validateFrames -> coalesce() if >1 -> per image:
//   autoOrient(); icc profile present? transformColorSpace(sRGB) : colorSpace!==sRGB ? set sRGB;
//   resetPage(); strip(); depth=8.
// validateFrames: >48 frames -> 'dimensions'; checkDimensions per frame + canvas (4096/side, 12.5MP);
//   animated: canvasW*canvasH*frames > 12,000,000 -> 'dimensions'.
// convert(images,'avif',fields): images.length===1 OR to!=='gif'&&to!=='webp' -> still branch:
//   resizeConversion(images[0],fields); encode(images[0],'avif',quality):
//   prepareOutput(avif): image.quality = quality ?? 85 (NO speed define, NO lossless branch for AVIF;
//   contrast webp branch just below it which sets lossless/method). image.write(MagickFormat.Avif)
//   with verifyOutput: identify(bytes) must === 'avif' (ftyp: 'avis' anywhere -> 'sequence' throw).
// Equivalence limits: Node uses repo x86 magick.wasm bytes with initializeImageMagick (the browser
//   build, as in image-worker.ts via URL). sharp only CREATES fixtures and decodes/measures in Node;
//   it never runs the browser path. Browser agreement within logged tolerances is asserted by
//   tests/webp-to-avif-landing.spec.ts, not proven here. AVIF byte counts are probe measurements,
//   not a promise for every runtime/image. Deviation references are stated per case: lossless cases
//   compare to the exact master; lossy cases compare to the sharp-decoded WebP (what the decoder
//   hands the AVIF encoder), with master-vs-decoded VP8 loss reported separately.

const here = fileURLToPath(new URL('./', import.meta.url));
const fxDir = fileURLToPath(new URL('../../tests/fixtures/examples/webp-to-avif/', import.meta.url));
await mkdir(fxDir, { recursive: true });
await mkdir(here, { recursive: true });

const W = 64, H = 32;
function pxFrom(data, info, x, y) { const o = (y * info.width + x) * info.channels; return [...data.subarray(o, o + 4)]; }
function chunksOf(buf) {
  const out = [];
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF' || buf.subarray(8, 12).toString('ascii') !== 'WEBP') return out;
  let o = 12;
  while (o + 8 <= buf.length) {
    const t = buf.subarray(o, o + 4).toString('ascii');
    const s = buf.readUInt32LE(o + 4);
    out.push(`${t}:${s}`);
    o += 8 + s + (s % 2);
    if (s > buf.length) break;
  }
  return out;
}

// ---------- fixture designs (masters) ----------
// Static master (RGBA): three opaque 16px bands + right band split by alpha.
//   rose 172,32,84 | blue 18,96,196 | amber 210,140,28 | right-top semi 28,44,120,128 | right-bottom transparent 64,64,64,0
function staticMasterRGBA() {
  const raw = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    let p;
    if (x < 16) p = [172, 32, 84, 255];
    else if (x < 32) p = [18, 96, 196, 255];
    else if (x < 48) p = [210, 140, 28, 255];
    else p = y < 16 ? [28, 44, 120, 128] : [64, 64, 64, 0];
    raw[o] = p[0]; raw[o + 1] = p[1]; raw[o + 2] = p[2]; raw[o + 3] = p[3];
  }
  return raw;
}
function staticMasterOpaque() { // same RGB, alpha forced opaque (for simple lossy VP8)
  const raw = Buffer.from(staticMasterRGBA());
  for (let i = 0; i < W * H; i++) raw[i * 4 + 3] = 255;
  return raw;
}
// Animated masters: frame1 left opaque 214,64,28; top-right transparent; bottom-right 28,110,190.
// frame2 solid opaque 92,36,168 purple everywhere.
function animFrame1() {
  const raw = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    let p;
    if (x < 32) p = [214, 64, 28, 255];
    else if (y < 16) p = [0, 0, 0, 0];
    else p = [28, 110, 190, 255];
    raw[o] = p[0]; raw[o + 1] = p[1]; raw[o + 2] = p[2]; raw[o + 3] = p[3];
  }
  return raw;
}
function animFrame2() {
  const raw = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { const o = i * 4; raw[o] = 92; raw[o + 1] = 36; raw[o + 2] = 168; raw[o + 3] = 255; }
  return raw;
}

// ---------- 1) fixtures via sharp ----------
const losslessWebp = await sharp(staticMasterRGBA(), { raw: { width: W, height: H, channels: 4 } })
  .webp({ lossless: true }).toBuffer();
console.log('static-lossless.webp bytes', losslessWebp.length, 'RIFF/WEBP', losslessWebp.subarray(0, 4).toString('ascii') + '/' + losslessWebp.subarray(8, 12).toString('ascii'), 'chunks', chunksOf(losslessWebp).join(' '));
console.log('static-lossless.webp meta', JSON.stringify(await sharp(losslessWebp).metadata()));

const lossyWebp = await sharp(staticMasterOpaque(), { raw: { width: W, height: H, channels: 4 } })
  .webp({ lossless: false, quality: 90 }).toBuffer();
console.log('static-lossy.webp bytes', lossyWebp.length, 'chunks', chunksOf(lossyWebp).join(' '));
console.log('static-lossy.webp meta', JSON.stringify(await sharp(lossyWebp).metadata()));

// Animated WebP built per instructions: animated GIF input -> sharp animated WebP output.
const animGif = await sharp(Buffer.concat([animFrame1(), animFrame2()]), { raw: { width: W, height: H * 2, channels: 4, pageHeight: H } })
  .gif({ delay: [100, 100] }).toBuffer();
console.log('anim intermediate gif bytes', animGif.length, 'meta', JSON.stringify(await sharp(animGif).metadata()));
const animatedWebp = await sharp(animGif, { animated: true }).webp({ lossless: false, quality: 90 }).toBuffer();
console.log('animated.webp bytes', animatedWebp.length, 'chunks', chunksOf(animatedWebp).join(' '));
console.log('animated.webp meta', JSON.stringify(await sharp(animatedWebp).metadata()));

// Extra fixture: lossy+alpha extended (VP8X+ALPH+VP8) — published as the fourth fixture.
const lossyAlphaWebp = await sharp(staticMasterRGBA(), { raw: { width: W, height: H, channels: 4 } })
  .webp({ lossless: false, quality: 90 }).toBuffer();
console.log('static-lossy-alpha.webp bytes', lossyAlphaWebp.length, 'chunks', chunksOf(lossyAlphaWebp).join(' '));
console.log('static-lossy-alpha.webp meta', JSON.stringify(await sharp(lossyAlphaWebp).metadata()));

// publish source fixtures (test assets only, never served by the landing)
await writeFile(fxDir + 'static-lossless.webp', losslessWebp);
await writeFile(fxDir + 'static-lossy.webp', lossyWebp);
await writeFile(fxDir + 'static-lossy-alpha.webp', lossyAlphaWebp);
await writeFile(fxDir + 'animated.webp', animatedWebp);
console.log('published fixtures to tests/fixtures/examples/webp-to-avif/ (lossless, lossy, lossy-alpha, animated)');

async function decodedPixels(label, bytes, page) {
  const d = await sharp(bytes, { page }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(`${label} page ${page} decoded info`, JSON.stringify(d.info));
  for (const [x, y] of [[8, 16], [24, 16], [40, 16], [56, 8], [56, 24], [16, 8], [48, 8], [40, 8], [48, 24], [0, 0], [63, 31]]) {
    if (x < d.info.width && y < d.info.height) console.log(`${label} page ${page} pixel ${x},${y}`, pxFrom(d.data, d.info, x, y));
  }
  return d;
}
const losslessDec = await decodedPixels('lossless src (sharp)', losslessWebp, 0);
const lossyDec = await decodedPixels('lossy src (sharp)', lossyWebp, 0);
const animDec0 = await decodedPixels('animated src (sharp)', animatedWebp, 0);
const animDec1 = await decodedPixels('animated src (sharp)', animatedWebp, 1);

// master-vs-decoded deviation (same dims)
function deviationVsMaster(decData, masterFn, label) {
  let maxRgb = 0, sumRgb = 0, n = 0, maxA = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4; const m = masterFn(x, y);
    for (let c = 0; c < 3; c++) { const d = Math.abs(decData[o + c] - m[c]); if (d > maxRgb) maxRgb = d; sumRgb += d; n++; }
    maxA = Math.max(maxA, Math.abs(decData[o + 3] - m[3]));
  }
  console.log(`${label} master-vs-decoded deviation: maxRGB=${maxRgb} meanAbsRGB=${(sumRgb / n).toFixed(3)} maxAlpha=${maxA}`);
}
const staticMasterPx = (x, y) => {
  if (x < 16) return [172, 32, 84, 255];
  if (x < 32) return [18, 96, 196, 255];
  if (x < 48) return [210, 140, 28, 255];
  return y < 16 ? [28, 44, 120, 128] : [64, 64, 64, 0];
};
const opaqueMasterPx = (x, y) => { const p = staticMasterPx(x, y); return [p[0], p[1], p[2], 255]; };
deviationVsMaster(losslessDec.data, staticMasterPx, 'lossless sharp-decoded vs master');
// opaque/semi-only (alpha>0) deviation: isolates the alpha-0 RGB zeroing from true pixel loss.
{
  let maxRgb = 0, maxA = 0, n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4; const m = staticMasterPx(x, y);
    if (m[3] === 0) continue;
    for (let c = 0; c < 3; c++) maxRgb = Math.max(maxRgb, Math.abs(losslessDec.data[o + c] - m[c]));
    maxA = Math.max(maxA, Math.abs(losslessDec.data[o + 3] - m[3])); n++;
  }
  console.log(`lossless sharp-decoded vs master (alpha>0 pixels only, n=${n}): maxRGB=${maxRgb} maxAlpha=${maxA}`);
}
deviationVsMaster(lossyDec.data, opaqueMasterPx, 'lossy sharp-decoded vs master (VP8 loss already baked in)');

// ---------- 2) MagickWASM x86 mirror ----------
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
  if (bytes.length < 12) return undefined;
  const ascii = (o, s) => Buffer.from(bytes.subarray(o, o + s)).toString('ascii');
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'webp';
  const brands = isoBrands(bytes);
  if (brands) {
    console.log(label, 'ftyp brands', brands, 'major@8', brands[0]);
    if (brands.some(b => ['avis', 'hevc', 'hevx', 'msf1'].includes(b))) return 'sequence-THROW';
    if (brands.includes('avif')) return 'avif';
  }
  return undefined;
}
console.log('identify(static-lossless.webp)', identifyMirror(new Uint8Array(losslessWebp)));
console.log('identify(static-lossy.webp)', identifyMirror(new Uint8Array(lossyWebp)));
console.log('identify(animated.webp)', identifyMirror(new Uint8Array(animatedWebp)));
console.log("identify('not a webp file at all')", identifyMirror(new Uint8Array(Buffer.from('not a webp file at all'))), '(worker: variantError ?? invalid)');
console.log("identify(RIFF/WEBP + garbage)", identifyMirror(new Uint8Array(Buffer.concat([Buffer.from('RIFF\x08\x00\x00\x00WEBP'), Buffer.alloc(32, 0xff)]))), '(passes sniff, decoder must refuse)');

function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.WebP, frameCount: undefined });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(label, 'ping len', images.length);
  for (let i = 0; i < images.length; i++) {
    const im = images[i];
    console.log(`${label} ping[${i}]`, im.width, 'x', im.height, 'page', JSON.stringify(im.page), 'depth', im.depth, 'colorSpace', String(im.colorSpace), 'profiles', im.profileNames, 'hasAlpha', im.hasAlpha);
  }
  validateFramesMirror(images, true, label + ' ping');
  images.read(bytes, settings);
  console.log(label, 'read len', images.length);
  validateFramesMirror(images, true, label + ' read');
  for (let i = 0; i < images.length; i++) {
    const im = images[i];
    console.log(`${label} read[${i}]`, im.width, 'x', im.height, 'page', JSON.stringify(im.page), 'hasAlpha', im.hasAlpha);
  }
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
    else console.log(label, 'already sRGB, no icc profile (frame)', images.indexOf ? '' : '');
    image.resetPage(); image.strip(); image.depth = 8;
  }
  console.log(label, 'post-process [0]', images[0].width, 'x', images[0].height, 'depth', images[0].depth, 'hasAlpha', images[0].hasAlpha, 'colorSpace', String(images[0].colorSpace));
  return images;
}
function convertMirror(images, label, { widthField, heightField, quality } = {}, outName) {
  console.log(label, 'images.length before convert', images.length, '(still-branch: to=avif is neither gif nor webp, so writes images[0] only)');
  const image = images[0];
  if (widthField !== undefined || heightField !== undefined) {
    const scale = Math.min(widthField === undefined ? Infinity : widthField / image.width, heightField === undefined ? Infinity : heightField / image.height);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    if (!(tw === image.width && th === image.height)) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(label, 'resized images[0] to', tw, 'x', th);
  }
  image.quality = quality ?? 85;
  console.log(label, 'quality set to', image.quality);
  let out;
  image.write(MagickFormat.Avif, b => { out = Uint8Array.from(b); });
  const id = identifyMirror(out, label + ' output');
  console.log(label, 'output bytes', out.length, 'identifyMirror', id, '(verifyOutput passes iff avif; avis would be sequence-THROW)');
  if (outName) await_write(here + outName, out);
  return out;
}
function await_write(p, d) { writeFile(p, d).catch(e => console.log('write failed', p, String(e))); }

function pngTransport(image) { let out; image.write(MagickFormat.Png, b => { out = Uint8Array.from(b); }); return out; }

async function describeAvif(bytes, label, refData, refLabel) {
  console.log(label, 'bytes', bytes.length, 'ftyp', Buffer.from(bytes.subarray(4, 8)).toString('ascii'), 'major@8', Buffer.from(bytes.subarray(8, 12)).toString('ascii'));
  console.log(label, 'sharp meta', JSON.stringify(await sharp(bytes).metadata()));
  const out = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'raw info', JSON.stringify(out.info));
  for (const [x, y] of [[8, 16], [24, 16], [40, 16], [56, 8], [56, 24], [16, 8], [40, 8], [48, 24], [0, 0], [63, 31]]) {
    if (x < out.info.width && y < out.info.height) console.log(`${label} pixel ${x},${y}`, pxFrom(out.data, out.info, x, y));
  }
  if (out.info.width === W && out.info.height === H && refData) {
    let maxRgb = 0, sumRgb = 0, nRgb = 0, maxA = 0;
    for (let i = 0; i < W * H * 4; i += 4) {
      for (let c = 0; c < 3; c++) { const d = Math.abs(out.data[i + c] - refData[i + c]); if (d > maxRgb) maxRgb = d; sumRgb += d; nRgb++; }
      maxA = Math.max(maxA, Math.abs(out.data[i + 3] - refData[i + 3]));
    }
    console.log(label, `deviation vs ${refLabel}: maxRGB=${maxRgb} meanAbsRGB=${(sumRgb / nRgb).toFixed(3)} maxAlpha=${maxA}`);
  }
  return out;
}

// 3) Static lossless defaults (quality blank -> 85) + Magick-decoded check
{
  const images = readMirror(new Uint8Array(losslessWebp), 'LOSSLESS');
  const png = pngTransport(images[0]);
  const pd = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log('LOSSLESS magick-decoded(via PNG) pixels: (8,16)=[' + pxFrom(pd.data, pd.info, 8, 16) + '] (56,8)=[' + pxFrom(pd.data, pd.info, 56, 8) + '] (56,24)=[' + pxFrom(pd.data, pd.info, 56, 24) + ']');
  // magick vs sharp decode agreement (lossless should be exact)
  let maxDiff = 0;
  for (let i = 0; i < Math.min(pd.data.length, losslessDec.data.length); i++) maxDiff = Math.max(maxDiff, Math.abs(pd.data[i] - losslessDec.data[i]));
  console.log('LOSSLESS magick-vs-sharp decode max channel diff', maxDiff);
  const out = convertMirror(images, 'LOSSLESS default q85', {}, 'lossless-default.avif');
  await describeAvif(out, 'LOSSLESS default q85', losslessDec.data, 'sharp-decoded lossless WebP');
  images.dispose();
}
// 4) Static lossless quality 100 / 50 (no lossless branch) + width 32
for (const q of [100, 50]) {
  const images = readMirror(new Uint8Array(losslessWebp), `LOSSLESS q${q}`);
  const out = convertMirror(images, `LOSSLESS q${q}`, { quality: q }, `lossless-q${q}.avif`);
  await describeAvif(out, `LOSSLESS q${q}`, losslessDec.data, 'sharp-decoded lossless WebP');
  images.dispose();
}
{
  const images = readMirror(new Uint8Array(losslessWebp), 'LOSSLESS w32');
  const out = convertMirror(images, 'LOSSLESS w32 q85', { widthField: 32 }, 'lossless-w32.avif');
  console.log('LOSSLESS w32 meta', JSON.stringify(await sharp(out).metadata()), 'brand@8', Buffer.from(out.subarray(8, 12)).toString('ascii'));
  const d = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const [x, y] of [[4, 8], [12, 8], [20, 8], [28, 4], [28, 12]]) console.log(`LOSSLESS w32 pixel ${x},${y}`, pxFrom(d.data, d.info, x, y));
  images.dispose();
}
// 5) Static lossy (VP8) defaults: AVIF vs decoded lossy source (second generation)
{
  const images = readMirror(new Uint8Array(lossyWebp), 'LOSSY');
  const png = pngTransport(images[0]);
  const pd = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log('LOSSY magick-decoded(via PNG) pixels: (8,16)=[' + pxFrom(pd.data, pd.info, 8, 16) + '] (24,16)=[' + pxFrom(pd.data, pd.info, 24, 16) + '] (40,16)=[' + pxFrom(pd.data, pd.info, 40, 16) + '] (56,8)=[' + pxFrom(pd.data, pd.info, 56, 8) + '] (56,24)=[' + pxFrom(pd.data, pd.info, 56, 24) + ']');
  let maxDiff = 0, sum = 0, n = 0;
  for (let i = 0; i < pd.data.length; i++) { const d = Math.abs(pd.data[i] - lossyDec.data[i]); if (d > maxDiff) maxDiff = d; sum += d; n++; }
  console.log('LOSSY magick-vs-sharp decode max diff', maxDiff, 'mean', (sum / n).toFixed(3));
  const out = convertMirror(images, 'LOSSY default q85', {}, 'lossy-default.avif');
  await describeAvif(out, 'LOSSY default q85', lossyDec.data, 'sharp-decoded lossy WebP');
  images.dispose();
}
// 6) Probe-only lossy+alpha extended defaults
{
  const images = readMirror(new Uint8Array(lossyAlphaWebp), 'LOSSY-ALPHA(probe-only)');
  const out = convertMirror(images, 'LOSSY-ALPHA default q85', {}, 'lossy-alpha-default.avif');
  const dec = await sharp(lossyAlphaWebp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  await describeAvif(out, 'LOSSY-ALPHA default q85', dec.data, 'sharp-decoded lossy-alpha WebP');
  images.dispose();
}
// 7) Animated defaults: THE central question. Still branch writes images[0] only.
{
  const images = readMirror(new Uint8Array(animatedWebp), 'ANIMATED');
  // magick coalesced frame pixels via PNG for both frames (decode truth)
  for (let i = 0; i < images.length; i++) {
    const png = pngTransport(images[i]);
    const pd = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    console.log(`ANIMATED magick frame[${i}] pixels: (8,16)=[${pxFrom(pd.data, pd.info, 8, 16)}] (40,8)=[${pxFrom(pd.data, pd.info, 40, 8)}] (48,24)=[${pxFrom(pd.data, pd.info, 48, 24)}] (0,0)=[${pxFrom(pd.data, pd.info, 0, 0)}]`);
  }
  const out = convertMirror(images, 'ANIMATED default q85', {}, 'animated-default.avif');
  const r0 = await describeAvif(out, 'ANIMATED default q85 vs frame0', animDec0.data, 'sharp-decoded animated page0');
  // frame-2 absence: distance from solid purple 92,36,168 at samples + closest-pixel scan
  const purple = [92, 36, 168];
  let minDist = Infinity, minAt = null;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = pxFrom(r0.data, r0.info, x, y);
    const dist = Math.abs(p[0] - purple[0]) + Math.abs(p[1] - purple[1]) + Math.abs(p[2] - purple[2]);
    if (dist < minDist) { minDist = dist; minAt = [x, y, p]; }
  }
  console.log('ANIMATED output closest pixel to frame2 purple (Manhattan RGB dist)', minDist, 'at', minAt, '(large = frame2 absent)');
  await describeAvif(out, 'ANIMATED default q85 vs frame1(decoded)', animDec1.data, 'sharp-decoded animated page1');
  images.dispose();
}
// 8) Refusals: bad bytes fail identify; RIFF/WEBP+garbage passes sniff but decoder refuses.
{
  const bad = new Uint8Array(Buffer.from('not a webp file at all'));
  console.log('refusal bad identify', identifyMirror(bad));
  try {
    const settings = new MagickReadSettings({ format: MagickFormat.WebP, frameCount: undefined });
    const images = MagickImageCollection.create();
    images.ping(bad, settings); images.read(bad, settings);
    console.log('bad bytes unexpectedly read, len', images.length);
    images.dispose();
  } catch (e) { console.log('bad bytes Magick threw:', String(e?.message ?? e).slice(0, 300)); }
  const garb = new Uint8Array(Buffer.concat([Buffer.from('RIFF\x08\x00\x00\x00WEBP'), Buffer.alloc(32, 0xff)]));
  console.log('refusal garbage identify', identifyMirror(garb));
  try {
    const settings = new MagickReadSettings({ format: MagickFormat.WebP, frameCount: undefined });
    const images = MagickImageCollection.create();
    images.ping(garb, settings);
    console.log('garbage ping len', images.length);
    images.read(garb, settings);
    console.log('garbage bytes unexpectedly read, len', images.length);
    images.dispose();
  } catch (e) { console.log('garbage Magick threw:', String(e?.message ?? e).slice(0, 300)); }
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
  console.log('refusal png-as-webp identify (expect png, not webp)', identifyMirror(new Uint8Array(png)) === 'webp' ? 'webp' : 'not-webp: ' + identifyMirror(new Uint8Array(png)));
}
console.log('done');
