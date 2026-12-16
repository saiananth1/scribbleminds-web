import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Deterministic 64x32 RGBA source, frame 1: four 16px vertical bands.
//  x0-15 orange (238,118,28,255); x16-31 purple (86,44,168,255);
//  x32-47 semi-transparent teal (18,164,178,128); x48-63 transparent (0,0,0,0).
const W = 64, H = 32;
const FRAME1 = [[238,118,28,255],[86,44,168,255],[18,164,178,128],[0,0,0,0]];
// Frame 2 (animated fixture only): completely different opaque bands, so a PNG that
// showed frame 2, a blend, or a partial-frame fragment could not pass as frame 1.
const FRAME2 = [[10,200,60,255],[240,220,20,255],[200,20,120,255],[30,30,230,255]];

function bandsRaw(bands, pages = 1) {
  const raw = Buffer.alloc(W * H * 4 * pages);
  for (let p = 0; p < pages; p++) {
    const b = p === 0 ? bands : FRAME2;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) raw.set(b[Math.floor(x / 16)], ((y + p * H) * W + x) * 4);
  }
  return raw;
}
const authored = bandsRaw(FRAME1);
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const fixtureDir = fileURLToPath(new URL('../../tests/fixtures/examples/webp-to-png/', import.meta.url));
await mkdir(fixtureDir, { recursive: true });

// --- Fixtures via sharp -------------------------------------------------
// Still lossless (VP8L): exact-pixel baseline.
const losslessWebp = await sharp(authored, { raw: { width: W, height: H, channels: 4 } }).webp({ lossless: true }).toBuffer();
await writeFile(here('./bands-lossless.webp'), losslessWebp);
await writeFile(`${fixtureDir}bands.webp`, losslessWebp);
console.log('fixture lossless: sharp .webp({lossless:true}) from raw RGBA bands');
console.log(' lossless bytes', losslessWebp.length, 'RIFF', losslessWebp.subarray(0,4).toString('ascii'), 'WEBP', losslessWebp.subarray(8,12).toString('ascii'), 'chunk@12', losslessWebp.subarray(12,16).toString('ascii'));
console.log(' lossless sharp meta', JSON.stringify(await sharp(losslessWebp).metadata()));

// Still lossy (VP8, quality 75): deviation-from-authored measurement only (probe-local, not a test fixture).
const lossyWebp = await sharp(authored, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 75 }).toBuffer();
await writeFile(here('./bands-lossy.webp'), lossyWebp);
console.log('fixture lossy(q75): sharp .webp({quality:75}) from same raw');
console.log(' lossy bytes', lossyWebp.length, 'chunk@12', lossyWebp.subarray(12,16).toString('ascii'), 'meta', JSON.stringify(await sharp(lossyWebp).metadata()));

// Animated lossless, 2 frames via sharp raw pageHeight stacking (frame1 top, frame2 below).
const stacked = bandsRaw(FRAME1, 2);
const animatedWebp = await sharp(stacked, { raw: { width: W, height: H * 2, channels: 4, pageHeight: H } }).webp({ lossless: true }).toBuffer();
await writeFile(here('./two-frame.webp'), animatedWebp);
await writeFile(`${fixtureDir}two-frame.webp`, animatedWebp);
console.log('fixture animated: sharp raw pageHeight=32 (2 stacked frames) .webp({lossless:true})');
console.log(' animated bytes', animatedWebp.length, 'chunk@12', animatedWebp.subarray(12,16).toString('ascii'));
console.log(' animated sharp meta', JSON.stringify(await sharp(animatedWebp).metadata()));

// --- Pixel helpers ------------------------------------------------------
function px(buf, info, x, y, page = 0) {
  const o = ((y + page * H) * info.width + x) * 4;
  return [...buf.subarray(o, o + 4)];
}
async function decoded(buffer, { animated = false } = {}) {
  const r = await sharp(buffer, { animated }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return r;
}
async function samples(label, buffer, points, opts) {
  const r = await decoded(buffer, opts);
  console.log(label, 'raw info', JSON.stringify(r.info));
  for (const [x, y, p = 0] of points) console.log(' ', label, `pixel ${x},${y}${p ? ` page${p}` : ''}`, px(r.data, r.info, x, y, p));
  return r;
}
function diffStats(label, a, b) {
  // a,b raw buffers same length; per-channel absolute diff stats.
  let max = 0, sum = 0, diffPixels = 0, diffSamples = 0;
  for (let i = 0; i < a.length; i += 4) {
    let pd = false;
    for (let c = 0; c < 4; c++) { const d = Math.abs(a[i + c] - b[i + c]); if (d) { pd = true; diffSamples++; } sum += d; if (d > max) max = d; }
    if (pd) diffPixels++;
  }
  console.log(` diff ${label}: pixels ${diffPixels}/${a.length / 4} differ, channel-samples ${diffSamples}/${a.length}, maxAbsDiff ${max}, meanAbsDiffPerSample ${(sum / a.length).toFixed(4)}`);
  return { max, diffPixels };
}
const interior = [[8,16],[24,16],[40,16],[56,16],[8,4],[24,28],[40,4],[56,28]];
const edges = [[15,16],[16,16],[31,16],[32,16],[47,16],[48,16],[0,0],[63,31]];

// Sharp-decode checks vs authored.
const llDec = await samples('lossless-decoded(sharp)', losslessWebp, [...interior, ...edges]);
diffStats('lossless sharp-decoded vs authored', llDec.data, authored);
const lossyDec = await samples('lossy-decoded(sharp)', lossyWebp, [...interior, ...edges]);
diffStats('lossy sharp-decoded vs authored', lossyDec.data, authored);
const animDec = await samples('animated-decoded(sharp, animated)', animatedWebp,
  [...interior.map(([x,y]) => [x,y,0]), ...interior.map(([x,y]) => [x,y,1])], { animated: true });
diffStats('animated page0 vs authored frame1', animDec.data.subarray(0, W*H*4), authored);
diffStats('animated page1 vs authored frame2', animDec.data.subarray(W*H*4), bandsRaw(FRAME2));
// Sharp still-only decode of animated file (no animated flag) should be page0-sized.
const animStill = await decoded(animatedWebp);
console.log(' animated still-decode(sharp) info', JSON.stringify(animStill.info), 'pixel8,16', px(animStill.data, animStill.info, 8, 16));

// --- Code-equivalent Magick mirror of src/tools/image/image-codecs.ts ---
// readImages(from='webp'): animated=true -> frameCount undefined (all frames); ping+read
//   with validateFrames (frames<=48, each <=4096px/12.5MP, canvas<=4096px/12.5MP,
//   canvas*frames<=12,000,000); coalesce() when >1 frame; per image autoOrient(),
//   icc->bundled sRGB profile else colorSpace=sRGB, resetPage(), strip(), depth=8.
// convert(to='png'): still branch (to is not gif/webp) -> resizeConversion(images[0])
//   (blank=no-op; one side scales proportionally, both fit inside, Lanczos), then
//   encode PNG (prepareOutput for png: no alpha removal, no quality step).
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK, bytes', wasm.length);

const MAX_DIM = 4096, MAX_PIX = 12_500_000, MAX_FRAMES = 48, MAX_ANIM_PIX = 12_000_000;
function validateMirror(images) {
  if (!images.length) throw new Error('invalid');
  if (images.length > MAX_FRAMES) throw new Error('dimensions');
  let cw = 0, ch = 0;
  for (const im of images) {
    const { width, height, page } = im;
    if (width > MAX_DIM || height > MAX_DIM || width * height > MAX_PIX) throw new Error('dimensions');
    cw = Math.max(cw, page.width, width + Math.max(0, page.x));
    ch = Math.max(ch, page.height, height + Math.max(0, page.y));
  }
  if (cw > MAX_DIM || ch > MAX_DIM || cw * ch > MAX_PIX) throw new Error('dimensions');
  if (cw * ch * images.length > MAX_ANIM_PIX) throw new Error('dimensions');
  return { cw, ch };
}

function magickConvert(label, bytes, width) {
  const settings = new MagickReadSettings({ format: MagickFormat.WebP }); // frameCount undefined: all frames
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  const v1 = validateMirror(images);
  console.log(` ${label} ping(len=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} canvas=${v1.cw}x${v1.ch} animPixels=${v1.cw*v1.ch*images.length} profiles=${JSON.stringify(images[0].profileNames)} hasAlpha=${images[0].hasAlpha})`);
  images.read(bytes, settings);
  const v2 = validateMirror(images);
  console.log(` ${label} read(len=${images.length} canvas=${v2.cw}x${v2.ch})`);
  if (images.length > 1) images.coalesce();
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
    } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
    image.resetPage(); image.strip(); image.depth = 8;
  }
  console.log(` ${label} after-coalesce len=${images.length} [0]=${images[0].width}x${images[0].height} hasAlpha=${images[0].hasAlpha}`);
  const image = images[0];
  if (width !== undefined) {
    const scale = Math.min(width / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width * scale)), th = Math.max(1, Math.round(image.height * scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    console.log(` ${label} resize fit width=${width} -> ${tw}x${th} (Lanczos)`);
  }
  let out; image.write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); });
  return out;
}

async function report(label, pngBytes, points, expectDecoded, outName) {
  await writeFile(here(`./${outName}`), pngBytes);
  console.log(`${label} PNG bytes`, pngBytes.length, 'meta', JSON.stringify(await sharp(pngBytes).metadata()));
  const r = await samples(label + ' PNG', pngBytes, points);
  diffStats(`${label} magick-PNG vs expected decoded`, r.data, expectDecoded);
  return r;
}

// Static lossless, blank size.
const llPng = magickConvert('lossless', new Uint8Array(losslessWebp));
await report('MAGICK lossless blank', llPng, [...interior, ...edges], llDec.data, 'bands-magick.png');
// Static lossless, width 32.
const llFit = magickConvert('lossless-w32', new Uint8Array(losslessWebp), 32);
await writeFile(here('./bands-magick-w32.png'), llFit);
console.log('MAGICK lossless w32 PNG bytes', llFit.length, 'meta', JSON.stringify(await sharp(llFit).metadata()));
await samples('fitted-w32 PNG', llFit, [[4,8],[12,8],[20,8],[28,8],[4,4],[20,12],[28,12]]);

// Lossy, blank size: PNG must equal Magick's own decode (what convert() encodes),
// which may differ from authored and should match sharp decode if both are libwebp.
const lossyPng = magickConvert('lossy', new Uint8Array(lossyWebp));
const lossyMagick = await report('MAGICK lossy blank', lossyPng, [...interior, ...edges], lossyDec.data, 'bands-lossy-magick.png');
diffStats('lossy magick-PNG vs authored (deviation carried into PNG)', lossyMagick.data, authored);

// Animated, blank size: still branch writes images[0] after coalesce -> frame 1 as displayed.
const animPng = magickConvert('animated', new Uint8Array(animatedWebp));
const animMagick = await report('MAGICK animated blank', animPng, [...interior, ...edges], animDec.data.subarray(0, W*H*4), 'two-frame-magick.png');
diffStats('animated magick-PNG vs frame2 decoded (must differ everywhere frame2 differs)', animMagick.data, animDec.data.subarray(W*H*4));
// Animated, width 32.
const animFit = magickConvert('animated-w32', new Uint8Array(animatedWebp), 32);
await writeFile(here('./two-frame-magick-w32.png'), animFit);
console.log('MAGICK animated w32 PNG bytes', animFit.length, 'meta', JSON.stringify(await sharp(animFit).metadata()));
await samples('animated-fitted-w32 PNG', animFit, [[4,8],[12,8],[20,8],[28,8]]);

// Cross-check: sharp PNG of decoded lossless (different encoder, byte count differs).
const sharpPng = await sharp(losslessWebp).png().toBuffer();
console.log('sharp PNG of lossless-decoded bytes', sharpPng.length, '(encoder-specific; magick bytes above are the processor-equivalent counts)');

// Dimension cap probe: 4097x4 lossless WebP pings at 4097 wide -> validateFrames refuses.
const wideRaw = Buffer.alloc(4097 * 4 * 4, 255);
const wideWebp = await sharp(wideRaw, { raw: { width: 4097, height: 4, channels: 4 } }).webp({ lossless: true }).toBuffer();
console.log('wide 4097x4 lossless WebP bytes', wideWebp.length, 'sharp dims', JSON.stringify(await sharp(wideWebp).metadata().then(m => ({ width: m.width, height: m.height }))));
{
  const settings = new MagickReadSettings({ format: MagickFormat.WebP });
  const images = MagickImageCollection.create();
  images.ping(new Uint8Array(wideWebp), settings);
  console.log(` magick ping wide: ${images[0].width}x${images[0].height} -> exceeds maxDimension 4096: ${images[0].width > 4096}`);
  images.dispose();
}
console.log('done');
