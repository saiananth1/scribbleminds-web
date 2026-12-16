import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, CompressionMethod } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Probe mirrors src/tools/image/image-codecs.ts for webp->tiff:
// identify(): 'webp' iff bytes 0-3 'RIFF' and 8-11 'WEBP' (line 161); TIFF verify needs Photometric 2.
// readImages(bytes,'webp'): animated=true => MagickReadSettings{format:WebP, frameCount:undefined};
//   ping -> validateFrames(animated) -> read -> validateFrames -> coalesce() if >1 -> per image:
//   autoOrient(); icc? transform to sRGB profile : colorSpace!=sRGB? set sRGB; resetPage(); strip(); depth=8.
// validateFrames: >48 frames -> dimensions; checkDimensions per frame (4096/side, 12.5MP), canvas
//   from page geometry; animated: canvasW*canvasH*frames > 12,000,000 -> dimensions.
// convert(images,'tiff',fields): to!=='gif'&&to!=='webp' -> still branch (even length>1):
//   resizeConversion(images[0],fields) fit-inside Lanczos; encode(images[0],'tiff'):
//   prepareOutput tiff (line 273): CompressionMethod.Zip ONLY; write Tiff; verifyOutput identify=='tiff'.
// Equivalence limits: Node uses repo x86 magick.wasm (same build worker loads); sharp CREATES fixtures
//   and decodes/measures sources+TIFFs in Node, never the browser path. Sharp/libwebp decode of a
//   lossy WebP may differ from Magick's VP8 decode by rounding, so lossy is compared with max-diff.
//   Browser byte equality is NOT proven by this probe alone.

const here = fileURLToPath(new URL('./', import.meta.url));
const fxDir = fileURLToPath(new URL('../../tests/fixtures/examples/webp-to-tiff/', import.meta.url));
await mkdir(fxDir, { recursive: true });
await mkdir(here, { recursive: true });

const W = 64, H = 32;
function pxFrom(data, info, x, y) { const o = (y * info.width + x) * info.channels; return [...data.subarray(o, o + 4)]; }

// --- Fixture painters (sharp raw -> webp) ---
// bands (opaque): 4x16px bands: red, blue, green-top/purple-bottom, amber.
function bandsRaw(channels) {
  const raw = Buffer.alloc(W * H * channels);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * channels;
    let r, g, b;
    if (x < 16) { [r, g, b] = [220, 36, 34]; }
    else if (x < 32) { [r, g, b] = [34, 84, 220]; }
    else if (x < 48) { [r, g, b] = y < 16 ? [36, 180, 90] : [120, 50, 160]; }
    else { [r, g, b] = [240, 200, 40]; }
    raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
    if (channels === 4) raw[o + 3] = 255;
  }
  return raw;
}
// alpha bands: alpha 255,255,128,0 ; last band RGB 0,0,0 (unambiguous under transparent)
function alphaRaw() {
  const raw = Buffer.alloc(W * H * 4);
  const alphas = [255, 255, 128, 0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    const band = Math.floor(x / 16);
    const cols = [[220, 36, 34], [34, 84, 220], [36, 180, 90], [0, 0, 0]];
    [raw[o], raw[o + 1], raw[o + 2]] = cols[band];
    raw[o + 3] = alphas[band];
  }
  return raw;
}
// animated frame2: four distinct bands, every sample point differs from frame1
function frame2Raw() {
  const raw = Buffer.alloc(W * H * 4);
  const cols = [[12, 34, 56], [78, 90, 12], [34, 56, 78], [90, 80, 70]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    [raw[o], raw[o + 1], raw[o + 2]] = cols[Math.floor(x / 16)];
    raw[o + 3] = 255;
  }
  return raw;
}

const bandsLossless = await sharp(bandsRaw(3), { raw: { width: W, height: H, channels: 3 } }).webp({ lossless: true }).toBuffer();
const bandsLossy = await sharp(bandsRaw(3), { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 90 }).toBuffer();
const bandsAlpha = await sharp(alphaRaw(), { raw: { width: W, height: H, channels: 4 } }).webp({ lossless: true }).toBuffer();
const animStack = Buffer.concat([bandsRaw(4), frame2Raw()]);
const animated = await sharp(animStack, { raw: { width: W, height: H * 2, channels: 4, pageHeight: H } }).webp({ lossless: true, delay: [120, 240], loop: 0 }).toBuffer();

const fixtures = { 'bands-lossless.webp': bandsLossless, 'bands-lossy.webp': bandsLossy, 'bands-alpha.webp': bandsAlpha, 'animated.webp': animated };
for (const [name, bytes] of Object.entries(fixtures)) {
  await writeFile(fxDir + name, bytes);
  await writeFile(here + name, bytes);
  const meta = await sharp(bytes).metadata();
  console.log(name, 'bytes', bytes.length, 'RIFF?', bytes.subarray(0, 4).toString('ascii'), 'WEBP?', bytes.subarray(8, 12).toString('ascii'),
    'meta', JSON.stringify({ format: meta.format, width: meta.width, height: meta.height, pages: meta.pages, channels: meta.channels, hasAlpha: meta.hasAlpha, space: meta.space, delay: meta.delay }));
  for (let p = 0; p < meta.pages; p++) {
    const d = await sharp(bytes, { page: p }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const [x, y] of [[8, 8], [24, 8], [40, 8], [40, 24], [56, 8], [8, 16], [24, 16], [40, 16], [56, 16], [0, 0], [63, 31]])
      console.log(`  ${name} sharp-decoded p${p} pixel ${x},${y}`, pxFrom(d.data, d.info, x, y));
  }
}

// --- TIFF tag parser ---
function tiffTags(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  const readShort = (at) => view.getUint16(at, le);
  const readLong = (at) => view.getUint32(at, le);
  const tags = new Map();
  let pages = 0; let next = readLong(4);
  while (next >= 8 && next + 2 <= bytes.length && pages < 10) {
    const count = readShort(next); pages += 1;
    for (let entry = next + 2; entry < next + 2 + count * 12; entry += 12) {
      const tag = readShort(entry); const type = readShort(entry + 2); const total = readLong(entry + 4);
      const values = [];
      if (type === 3) {
        if (total <= 2) values.push(...[readShort(entry + 8), readShort(entry + 10)].slice(0, total));
        else { const at = readLong(entry + 8); for (let i = 0; i < total; i += 1) values.push(readShort(at + i * 2)); }
      } else if (type === 4 && total === 1) values.push(readLong(entry + 8));
      else if (type === 1 && total === 1) values.push(view.getUint8(entry + 8));
      if (values.length) tags.set(tag, values);
    }
    next = readLong(next + 2 + count * 12);
    if (next === 0) break;
  }
  return { le, pages, tags };
}
function describeTiff(bytes, label) {
  const { le, pages, tags } = tiffTags(bytes);
  const g = (t) => tags.get(t);
  console.log(label, 'bytes', bytes.length, 'header', Buffer.from(bytes.subarray(0, 2)).toString('ascii'), 'le', le,
    'pages', pages, '256W', g(256), '257H', g(257), '258Bits', g(258), '259Compression', g(259), '262Photo', g(262),
    '277Samples', g(277), '278RowsPerStrip', g(278), '279StripBytes', g(279), '284Planar', g(284), '317Predictor', g(317),
    '338ExtraSamples', g(338) ? g(338) : '(absent)', '339SampleFormat', g(339) ? g(339) : '(absent)');
  return { pages, tags };
}
function identifyMirror(bytes) {
  const ascii = (o, s) => Buffer.from(bytes.subarray(o, o + s)).toString('ascii');
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'webp';
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  if (le || view.getUint32(0) === 0x4d4d002a) {
    const ifd = view.getUint32(4, le);
    if (ifd > bytes.length - 2) return undefined;
    const count = view.getUint16(ifd, le);
    if (ifd + 2 + count * 12 > bytes.length) return undefined;
    let rgb = false;
    for (let i = ifd + 2; i < ifd + 2 + count * 12; i += 12)
      if (view.getUint16(i, le) === 262) rgb = view.getUint16(i + 8, le) === 2;
    return rgb ? 'tiff' : undefined;
  }
  return undefined;
}
for (const [name, bytes] of Object.entries(fixtures)) console.log('identify', name, identifyMirror(new Uint8Array(bytes)));

// --- Magick WASM x86 mirror ---
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length, 'CompressionMethod.Zip=', CompressionMethod.Zip);
await initializeImageMagick(wasm);
console.log('initializeImageMagick OK');

const maxDimension = 4096, maxPixels = 12_500_000, maxFrames = 48, maxAnimationPixels = 12_000_000;
function checkDimensions(w, h) {
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || w > maxDimension || h > maxDimension || w * h > maxPixels) throw new Error('dimensions');
}
function validateFramesMirror(images, label) {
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
  if (cw * ch * images.length > maxAnimationPixels) throw new Error('dimensions');
  console.log(label, 'validateFrames OK frames', images.length, 'canvas', cw, 'x', ch, 'animPixels', cw * ch * images.length);
}
function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.WebP, frameCount: undefined });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(label, 'ping len', images.length);
  for (let i = 0; i < images.length; i++) { const im = images[i]; console.log(`${label} ping[${i}]`, im.width, 'x', im.height, 'depth', im.depth, 'colorSpace', String(im.colorSpace), 'profiles', im.profileNames, 'hasAlpha', im.hasAlpha, 'format', String(im.format)); }
  validateFramesMirror(images, label + ' ping');
  images.read(bytes, settings);
  console.log(label, 'read len', images.length);
  validateFramesMirror(images, label + ' read');
  if (images.length > 1) {
    images.coalesce();
    console.log(label, 'after coalesce len', images.length);
    for (let i = 0; i < images.length; i++) { const im = images[i]; console.log(`${label} coalesced[${i}]`, im.width, 'x', im.height, 'page', im.page.width, im.page.height, im.page.x, im.page.y, 'hasAlpha', im.hasAlpha); }
  }
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) { const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0)); image.transformColorSpace(new ColorProfile(profile)); console.log(label, 'icc branch'); }
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(label, 'set sRGB from', String(image.colorSpace)); image.colorSpace = ColorSpace.sRGB; }
    image.resetPage(); image.strip(); image.depth = 8;
  }
  console.log(label, 'post [0]', images[0].width, 'x', images[0].height, 'depth', images[0].depth, 'hasAlpha', images[0].hasAlpha, 'colorSpace', String(images[0].colorSpace), 'len', images.length);
  return images;
}
function convertMirror(images, label, { widthField } = {}) {
  const image = images[0]; // still branch: to='tiff' not in {gif,webp}
  if (widthField !== undefined) {
    const scale = widthField / image.width;
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    if (!(tw === image.width && th === image.height)) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(label, 'resized images[0] to', tw, 'x', th);
  }
  image.settings.compression = CompressionMethod.Zip;
  let out; image.write(MagickFormat.Tiff, (b) => { out = Uint8Array.from(b); });
  console.log(label, 'output bytes', out.length, 'identifyMirror', identifyMirror(out), '(verify passes iff tiff)');
  return out;
}
async function compare(label, tiff, srcBytes, srcPage = 0) {
  describeTiff(tiff, label);
  console.log(label, 'sharp meta', JSON.stringify(await sharp(tiff).metadata()));
  const dec = await sharp(tiff).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const src = await sharp(srcBytes, { page: srcPage }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'tiff raw', JSON.stringify(dec.info), 'src raw', JSON.stringify(src.info));
  for (const [x, y] of [[8, 8], [24, 8], [40, 8], [40, 24], [56, 8], [8, 16], [24, 16], [40, 16], [56, 16], [0, 0], [63, 31]]) {
    if (x < dec.info.width && y < dec.info.height)
      console.log(`${label} pixel ${x},${y}`, pxFrom(dec.data, dec.info, x, y), `src(p${srcPage})`, pxFrom(src.data, src.info, x, y));
  }
  if (dec.info.width === src.info.width && dec.info.height === src.info.height) {
    let maxDiff = 0, mismatch = 0;
    for (let i = 0; i < dec.data.length; i++) { const d = Math.abs(dec.data[i] - src.data[i]); if (d > maxDiff) maxDiff = d; if (d !== 0) mismatch++; }
    console.log(label, `vs src p${srcPage}: maxChannelDiff ${maxDiff} differingChannels ${mismatch}/${dec.data.length}`);
  }
  return dec;
}

let losslessOut;
{ const im = readMirror(new Uint8Array(bandsLossless), 'LOSSLESS'); losslessOut = convertMirror(im, 'LOSSLESS default'); await writeFile(here + 'bands-lossless.tiff', losslessOut); await compare('LOSSLESS default', losslessOut, bandsLossless, 0); im.dispose(); }
{ const im = readMirror(new Uint8Array(bandsLossless), 'LOSSLESS-W32'); const out = convertMirror(im, 'LOSSLESS w32', { widthField: 32 }); await writeFile(here + 'bands-lossless-w32.tiff', out); describeTiff(out, 'LOSSLESS w32'); console.log('LOSSLESS w32 sharp meta', JSON.stringify(await sharp(out).metadata())); const d = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); for (const [x, y] of [[4, 4], [12, 4], [20, 4], [20, 12], [28, 4]]) console.log(`LOSSLESS w32 pixel ${x},${y}`, pxFrom(d.data, d.info, x, y)); im.dispose(); }
{ const im = readMirror(new Uint8Array(bandsLossy), 'LOSSY'); const out = convertMirror(im, 'LOSSY default'); await writeFile(here + 'bands-lossy.tiff', out); await compare('LOSSY default', out, bandsLossy, 0); im.dispose(); }
{ const im = readMirror(new Uint8Array(bandsAlpha), 'ALPHA'); const out = convertMirror(im, 'ALPHA default'); await writeFile(here + 'bands-alpha.tiff', out); await compare('ALPHA default', out, bandsAlpha, 0); im.dispose(); }
{ const im = readMirror(new Uint8Array(bandsAlpha), 'ALPHA-W32'); const out = convertMirror(im, 'ALPHA w32', { widthField: 32 }); describeTiff(out, 'ALPHA w32'); const d = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); for (const [x, y] of [[4, 8], [12, 8], [20, 8], [28, 8]]) console.log(`ALPHA w32 pixel ${x},${y}`, pxFrom(d.data, d.info, x, y)); im.dispose(); }
// ANIMATED: frame-1 proof
let animOut;
{ const im = readMirror(new Uint8Array(animated), 'ANIMATED'); console.log('ANIMATED len before convert', im.length); animOut = convertMirror(im, 'ANIMATED default'); await writeFile(here + 'animated.tiff', animOut); await compare('ANIMATED default vs frame1', animOut, animated, 0); await compare('ANIMATED default vs frame2', animOut, animated, 1); im.dispose(); }
{ const im = readMirror(new Uint8Array(animated), 'ANIMATED-W32'); const out = convertMirror(im, 'ANIMATED w32', { widthField: 32 }); describeTiff(out, 'ANIMATED w32'); const d = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); for (const [x, y] of [[4, 4], [12, 4], [20, 4], [28, 4]]) console.log(`ANIMATED w32 pixel ${x},${y}`, pxFrom(d.data, d.info, x, y)); console.log('ANIMATED w32 == frame1?', 'see pixels above'); im.dispose(); }
console.log('ANIMATED TIFF == LOSSLESS(still, RGB) TIFF byte-identical?', Buffer.from(animOut).equals(Buffer.from(losslessOut)), 'anim bytes', animOut.length, 'lossless bytes', losslessOut.length);
{ const diffs = []; for (let i = 0; i < Math.min(animOut.length, losslessOut.length); i++) if (animOut[i] !== losslessOut[i]) diffs.push([i, losslessOut[i], animOut[i]]); console.log('ANIM vs LOSSLESS differing bytes (first 20):', JSON.stringify(diffs.slice(0, 20)), 'count', diffs.length); }

// refusals
for (const [label, bytes] of [['text', Buffer.from('not a webp, just text........')], ['truncated-lossless-40', bandsLossless.subarray(0, 40)], ['riff-not-webp', Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt ')]]) {
  console.log('REFUSAL', label, 'bytes', bytes.length, 'identifyMirror', identifyMirror(new Uint8Array(bytes)));
  try { const im = readMirror(new Uint8Array(bytes), 'REFUSAL-' + label); console.log('REFUSAL', label, 'UNEXPECTEDLY READ len', im.length); im.dispose(); }
  catch (e) { console.log('REFUSAL', label, 'threw:', String(e.message || e).slice(0, 220), e.relatedErrors ? e.relatedErrors.map((r) => String(r.message).slice(0, 160)) : ''); }
}
// over-cap width 4097 lossless (complete rows)
{
  const raw = Buffer.alloc(4097 * 4 * 3, 255);
  const wide = await sharp(raw, { raw: { width: 4097, height: 4, channels: 3 } }).webp({ lossless: true }).toBuffer();
  console.log('WIDE4097 webp bytes', wide.length, 'sharp meta', JSON.stringify(await sharp(wide).metadata()));
  try { const im = readMirror(new Uint8Array(wide), 'WIDE4097'); console.log('WIDE4097 UNEXPECTEDLY OK len', im.length); im.dispose(); }
  catch (e) { console.log('WIDE4097 threw:', String(e.message || e).slice(0, 220)); }
}
// 49 frames: frame cap even though only frame 1 exports. 64x32 x49 stacked.
{
  try {
    const one = bandsRaw(4); const stack = Buffer.alloc(one.length * 49);
    for (let i = 0; i < 49; i++) one.copy(stack, i * one.length);
    const many = await sharp(stack, { raw: { width: W, height: H * 49, channels: 4, pageHeight: H } }).webp({ lossless: true, delay: 100 }).toBuffer();
    console.log('MANY49 webp bytes', many.length, 'sharp meta pages', (await sharp(many).metadata()).pages);
    try { const im = readMirror(new Uint8Array(many), 'MANY49'); console.log('MANY49 UNEXPECTEDLY OK len', im.length, '-> convert would write [0]'); im.dispose(); }
    catch (e) { console.log('MANY49 threw:', String(e.message || e).slice(0, 220)); }
  } catch (e) { console.log('MANY49 creation failed:', e.message); }
}
console.log('done');
