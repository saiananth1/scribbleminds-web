import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, MagickColors, AlphaAction } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for webp->jpg:
// identify: bytes 0-3 'RIFF' and 8-11 'WEBP' -> 'webp'; jpg output starts FF D8 FF -> 'jpg' (verify passes).
// readImages(bytes,'webp'): animated=true => frameCount:undefined; ping->validateFrames->read->validateFrames
//   -> coalesce() if >1 -> per image autoOrient, icc? transform to bundled sRGB profile : !=sRGB set sRGB, resetPage, strip, depth=8.
// validateFrames: >48 frames -> dimensions; per-frame 4096/12.5MP; canvas dims; canvasW*canvasH*frames > 12,000,000 -> dimensions.
// convert(images,'jpg'): to!=='gif'&&to!=='webp' => still branch: resizeConversion(images[0],fields); encode(images[0],'jpg',quality)
//   prepareOutput jpg: backgroundColor=White; alpha(Remove); quality = quality ?? 92.
// resizeConversion: optionalDimension 1..4096 whole, fit-inside scale=min(...), round, Lanczos, resetPage; blank = no resize.
// Equivalence limits: Node repo x86 magick.wasm (same build the worker loads via package exports); sharp only
//   creates fixtures and decodes/measures. No browser byte-equality claim beyond what the spec asserts from this probe.

const here = fileURLToPath(new URL('./', import.meta.url));
const fxDir = fileURLToPath(new URL('../../tests/fixtures/examples/webp-to-jpg/', import.meta.url));
await mkdir(fxDir, { recursive: true });
await mkdir(here, { recursive: true });

// --- Fixtures built with sharp: 64x32, four 16px vertical bands ---
const W = 64, H = 32;
const bands = [[204, 72, 28, 255], [32, 92, 200, 255], [28, 160, 84, 128], [0, 0, 0, 0]];
function bandsRaw() {
  const buf = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) buf.set(bands[(x / 16) | 0], (y * W + x) * 4);
  return buf;
}
const frame2Solid = [196, 32, 140, 255];
function animatedRaw() {
  // Two 64x32 pages stacked: pageHeight makes sharp treat rows 32..63 as page 2.
  const buf = Buffer.alloc(W * H * 2 * 4);
  for (let y = 0; y < H * 2; y++) for (let x = 0; x < W; x++) {
    buf.set(y < H ? bands[(x / 16) | 0] : frame2Solid, (y * W + x) * 4);
  }
  return buf;
}

const lossy = await sharp(bandsRaw(), { raw: { width: W, height: H, channels: 4 } })
  .webp({ quality: 95, lossless: false }).toBuffer();
const lossless = await sharp(bandsRaw(), { raw: { width: W, height: H, channels: 4 } })
  .webp({ quality: 95, lossless: true }).toBuffer();
const animated = await sharp(animatedRaw(), { raw: { width: W, height: H * 2, channels: 4, pageHeight: H } })
  .webp({ quality: 95, lossless: true, animated: true, delay: 120 }).toBuffer();

await writeFile(fxDir + 'bands-lossy.webp', lossy);
await writeFile(fxDir + 'bands-lossless.webp', lossless);
await writeFile(fxDir + 'animated.webp', animated);

function riffChunks(buf) {
  const b = Buffer.from(buf);
  const chunks = [];
  let off = 12;
  while (off + 8 <= b.length) {
    const tag = b.subarray(off, off + 4).toString('ascii');
    const size = b.readUInt32LE(off + 4);
    chunks.push(`${tag}:${size}`);
    off += 8 + size + (size % 2);
  }
  return chunks.join(' ');
}
function pxAtSharpDecoded(label, bytes, page) {
  return sharp(Buffer.from(bytes), page ? { page } : undefined).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    .then((d) => {
      for (const [x, y] of [[8, 16], [24, 16], [40, 16], [56, 16]]) {
        const o = (y * d.info.width + x) * d.info.channels;
        console.log(`${label} sharp-decoded page${page ?? 0} (${x},${y})`, [...d.data.subarray(o, o + 4)]);
      }
      return d;
    });
}
for (const [label, bytes] of [['lossy fixture', lossy], ['lossless fixture', lossless], ['animated fixture', animated]]) {
  const meta = await sharp(Buffer.from(bytes)).metadata();
  console.log(label, 'bytes', bytes.length, 'head', Buffer.from(bytes.subarray(0, 12)).toString('ascii'), 'chunks', riffChunks(bytes),
    'meta', JSON.stringify({ format: meta.format, width: meta.width, height: meta.height, pages: meta.pages, pageHeight: meta.pageHeight, hasAlpha: meta.hasAlpha, delay: meta.delay }));
}
await pxAtSharpDecoded('lossy', lossy, 0);
await pxAtSharpDecoded('lossless', lossless, 0);
await pxAtSharpDecoded('animated frame1', animated, 0);
await pxAtSharpDecoded('animated frame2', animated, 1);

// --- Magick mirror ---
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm); console.log('init OK');
const profileText = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbB64 = profileText.match(/"([^"]+)"/)[1];
const srgbProfile = Uint8Array.from(Buffer.from(srgbB64, 'base64'));

const maxDimension = 4096, maxPixels = 12_500_000, maxFrames = 48, maxAnimationPixels = 12_000_000;
function checkDims(w, h) { if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1 || w > maxDimension || h > maxDimension || w * h > maxPixels) throw new Error('dimensions'); }
function validate(images, animatedFlag, label) {
  if (!images.length) throw new Error('invalid');
  if (images.length > maxFrames) throw new Error('dimensions');
  let cw = 0, ch = 0;
  for (const im of images) { checkDims(im.width, im.height); cw = Math.max(cw, im.page.width, im.width + Math.max(0, im.page.x)); ch = Math.max(ch, im.page.height, im.height + Math.max(0, im.page.y)); }
  checkDims(cw, ch);
  if (animatedFlag && cw * ch * images.length > maxAnimationPixels) throw new Error('dimensions');
  console.log(label, 'validate OK frames', images.length, 'canvas', cw, 'x', ch, 'animPx', cw * ch * images.length);
}
function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.WebP, frameCount: undefined });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  for (let i = 0; i < images.length; i++) { const im = images[i]; console.log(`${label} ping[${i}]`, im.width, 'x', im.height, 'page', JSON.stringify(im.page), 'depth', im.depth, 'cs', String(im.colorSpace), 'hasAlpha', im.hasAlpha, 'profiles', im.profileNames); }
  validate(images, true, label + ' ping');
  images.read(bytes, settings); validate(images, true, label + ' read');
  console.log(label, 'read len', images.length);
  if (images.length > 1) { images.coalesce(); console.log(label, 'coalesced len', images.length); for (let i = 0; i < images.length; i++) { const im = images[i]; console.log(`${label} coal[${i}]`, im.width, 'x', im.height, 'page', JSON.stringify(im.page), 'hasAlpha', im.hasAlpha); } }
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) { image.transformColorSpace(new ColorProfile(srgbProfile)); console.log(label, 'icc transformed'); }
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(label, 'set sRGB from', String(image.colorSpace)); image.colorSpace = ColorSpace.sRGB; }
    image.resetPage(); image.strip(); image.depth = 8;
  }
  console.log(label, 'post[0]', images[0].width, 'x', images[0].height, 'depth', images[0].depth, 'hasAlpha', images[0].hasAlpha, 'cs', String(images[0].colorSpace), 'profiles', images[0].profileNames);
  return images;
}
function convertMirror(images, label, { widthField, heightField, quality } = {}) {
  const image = images[0];
  console.log(label, 'convert: images.length', images.length, 'still branch (to=jpg) -> images[0] only; resize on images[0] dims', image.width, 'x', image.height);
  if (widthField !== undefined || heightField !== undefined) {
    const scale = Math.min(widthField === undefined ? Infinity : widthField / image.width, heightField === undefined ? Infinity : heightField / image.height);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    checkDims(tw, th);
    if (!(tw === image.width && th === image.height)) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(label, 'resized images[0] to', tw, 'x', th);
  }
  image.backgroundColor = MagickColors.White;
  image.alpha(AlphaAction.Remove);
  image.quality = quality ?? 92;
  console.log(label, 'prepareOutput jpg: bg White, alpha Remove, quality', image.quality, 'hasAlpha after', image.hasAlpha);
  let out; image.write(MagickFormat.Jpeg, (b) => { out = Uint8Array.from(b); });
  console.log(label, 'out bytes', out.length, 'SOI', [...out.subarray(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join(' '), 'identify jpg?', out[0] === 0xff && out[1] === 0xd8 && out[2] === 0xff);
  return out;
}
function jpegMarkers(bytes, label) {
  let i = 2; const found = [];
  while (i < bytes.length - 1) {
    if (bytes[i] !== 0xff) { i++; continue; }
    const m = bytes[i + 1];
    if (m === 0xda) { found.push(['SOS']); break; }
    if (m === 0xd8 || m === 0xd9 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      const prec = bytes[i + 4], hh = (bytes[i + 5] << 8) | bytes[i + 6], ww = (bytes[i + 7] << 8) | bytes[i + 8], comps = bytes[i + 9];
      const sampling = []; for (let c = 0; c < comps; c++) sampling.push(bytes[i + 10 + c * 3 + 1].toString(16).padStart(2, '0'));
      found.push([`SOF${m - 0xc0}`, `prec=${prec} ${ww}x${hh} comps=${comps} sampling=${sampling.join(',')}`]);
    }
    i += 2 + len;
  }
  console.log(label, 'markers', JSON.stringify(found));
}
async function flattenedSharpSource(bytes, page) {
  const d = await sharp(Buffer.from(bytes), { page }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const flat = Buffer.alloc(d.info.width * d.info.height * 3);
  for (let i = 0; i < d.info.width * d.info.height; i++) {
    const a = d.data[i * 4 + 3] / 255;
    for (let c = 0; c < 3; c++) flat[i * 3 + c] = Math.round(Math.round(d.data[i * 4 + c] * a + 255 * (1 - a)));
  }
  return { data: flat, info: { width: d.info.width, height: d.info.height, channels: 3 }, rgba: d };
}
async function describe(out, label, srcBytes, srcPage) {
  console.log('==', label, 'bytes', out.length);
  jpegMarkers(out, label);
  console.log(label, 'sharp meta', JSON.stringify(await sharp(Buffer.from(out)).metadata()));
  const dA = await sharp(Buffer.from(out)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const d = await sharp(Buffer.from(out)).raw().toBuffer({ resolveWithObject: true });
  for (const [x, y] of [[8, 16], [24, 16], [40, 16], [56, 16], [0, 0], [63, 31]]) if (x < d.info.width && y < d.info.height) {
    const o = (y * dA.info.width + x) * dA.info.channels;
    console.log(`${label} pixel (${x},${y})`, [...dA.data.subarray(o, o + 4)]);
  }
  const flat = await flattenedSharpSource(srcBytes, srcPage);
  if (d.info.width === flat.info.width && d.info.height === flat.info.height) {
    let max = 0, sum = 0, n = 0;
    for (let i = 0; i < flat.data.length; i += 3) for (let c = 0; c < 3; c++) { const dev = Math.abs(d.data[i + c] - flat.data[i + c]); if (dev > max) max = dev; sum += dev; n++; }
    console.log(label, `deviation vs sharp-decoded flattened src page${srcPage}: max ${max} mean ${(sum / n).toFixed(3)}`);
    // distance to frame2 solid (as sharp-decoded on page 1, centre)
    const f2 = flat.rgba; // not used
    let minDist = 1e9, arg = null;
    const target = frame2Solid.slice(0, 3);
    for (let i = 0; i < d.data.length; i += 3) {
      const dist = Math.abs(d.data[i] - target[0]) + Math.abs(d.data[i + 1] - target[1]) + Math.abs(d.data[i + 2] - target[2]);
      if (dist < minDist) { minDist = dist; arg = [d.data[i], d.data[i + 1], d.data[i + 2]]; }
    }
    console.log(label, 'min summed-channel distance to frame2 solid', frame2Solid.slice(0, 3), '=', minDist, 'at pixel', arg);
  }
  return dA;
}
async function describeResized(out, label, points) {
  console.log('==', label, 'bytes', out.length);
  jpegMarkers(out, label);
  console.log(label, 'sharp meta', JSON.stringify(await sharp(Buffer.from(out)).metadata()));
  const dA = await sharp(Buffer.from(out)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const [x, y] of points) { const o = (y * dA.info.width + x) * dA.info.channels; console.log(`${label} pixel (${x},${y})`, [...dA.data.subarray(o, o + 4)]); }
}

// lossless default
{
  const images = readMirror(new Uint8Array(lossless), 'LOSSLESS');
  const out = convertMirror(images, 'LOSSLESS default q92', {});
  await writeFile(here + 'lossless-default.jpg', out);
  await describe(out, 'LOSSLESS default q92 vs flattened src', lossless, 0);
  images.dispose();
}
// lossless q75 and w32
for (const q of [75]) {
  const images = readMirror(new Uint8Array(lossless), `LOSSLESS q${q}`);
  const out = convertMirror(images, `LOSSLESS q${q}`, { quality: q });
  await writeFile(here + `lossless-q${q}.jpg`, out);
  await describe(out, `LOSSLESS q${q} vs flattened src`, lossless, 0);
  images.dispose();
}
{
  const images = readMirror(new Uint8Array(lossless), 'LOSSLESS w32');
  const out = convertMirror(images, 'LOSSLESS w32', { widthField: 32 });
  await writeFile(here + 'lossless-w32.jpg', out);
  await describeResized(out, 'LOSSLESS w32', [[4, 8], [12, 8], [20, 8], [28, 8]]);
  images.dispose();
}
// lossy default
{
  const images = readMirror(new Uint8Array(lossy), 'LOSSY');
  const out = convertMirror(images, 'LOSSY default q92', {});
  await writeFile(here + 'lossy-default.jpg', out);
  await describe(out, 'LOSSY default q92 vs sharp-decoded flattened lossy src', lossy, 0);
  // also deviation vs ideal (pre-lossy) bands flattened
  const idealFlat = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) { const a = bands[(i % W / 16) | 0][3] / 255; for (let c = 0; c < 3; c++) idealFlat[i * 3 + c] = Math.round(bands[((i % W) / 16) | 0][c] * a + 255 * (1 - a)); }
  console.log('LOSSY jpg vs ideal bands flattened (lossy source already shifted): max/mean computed');
  const d = await sharp(Buffer.from(out)).raw().toBuffer({ resolveWithObject: true });
  let max = 0, sum = 0;
  for (let i = 0; i < idealFlat.length; i++) { const dev = Math.abs(d.data[i] - idealFlat[i]); if (dev > max) max = dev; sum += dev; }
  console.log('LOSSY vs ideal max', max, 'mean', (sum / idealFlat.length).toFixed(3));
  images.dispose();
}
// animated default: frame-1 proof
{
  const images = readMirror(new Uint8Array(animated), 'ANIMATED');
  const out = convertMirror(images, 'ANIMATED default q92', {});
  await writeFile(here + 'animated-default.jpg', out);
  await describe(out, 'ANIMATED vs frame1 flattened', animated, 0);
  await describe(out, 'ANIMATED vs frame2 flattened (solid 196,32,140)', animated, 1);
  images.dispose();
}
// animated w32
{
  const images = readMirror(new Uint8Array(animated), 'ANIMATED w32');
  const out = convertMirror(images, 'ANIMATED w32', { widthField: 32 });
  await writeFile(here + 'animated-w32.jpg', out);
  await describeResized(out, 'ANIMATED w32', [[4, 8], [12, 8], [20, 8], [28, 8]]);
  images.dispose();
}
// refusal probe: bad bytes
{
  const bad = new Uint8Array(Buffer.from('not a webp at all'));
  const isWebp = Buffer.from(bad.subarray(0, 4)).toString('ascii') === 'RIFF' && Buffer.from(bad.subarray(8, 12)).toString('ascii') === 'WEBP';
  console.log('identify(bad text) webp?', isWebp, '-> invalid path (processor falls back to invalid message)');
  try { const st = new MagickReadSettings({ format: MagickFormat.WebP, frameCount: undefined }); const im = MagickImageCollection.create(); im.ping(bad, st); im.read(bad, st); console.log('bad unexpectedly read len', im.length); im.dispose(); } catch (e) { console.log('bad Magick threw:', String(e).slice(0, 240)); }
  // RIFF/WEBP header but bogus chunks: identify passes, Magick read should throw
  const fake = Buffer.alloc(32); fake.write('RIFF', 0, 'ascii'); fake.write('WEBP', 8, 'ascii'); fake.write('VP8 ', 12, 'ascii'); fake.writeUInt32LE(12, 16);
  const isFake = fake.subarray(0, 4).toString('ascii') === 'RIFF' && fake.subarray(8, 12).toString('ascii') === 'WEBP';
  console.log('identify(fake RIFF/WEBP) webp?', isFake);
  try { const st = new MagickReadSettings({ format: MagickFormat.WebP, frameCount: undefined }); const im = MagickImageCollection.create(); im.ping(new Uint8Array(fake), st); console.log('fake ping len', im.length); im.read(new Uint8Array(fake), st); console.log('fake unexpectedly read len', im.length); im.dispose(); } catch (e) { console.log('fake Magick threw:', String(e).slice(0, 240)); }
}
console.log('done');
