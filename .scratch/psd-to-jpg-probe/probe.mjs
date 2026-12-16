// Probe: psd-to-jpg at tool defaults via code-equivalent path.
// State: replicates src/tools/image/image-codecs.ts readImages() + convert()/encode()/
// prepareOutput() for from='psd', to='jpg', using repo @imagemagick/magick-wasm 0.0.46
// x86 build (initializeImageMagick + dist/x86/magick.wasm = browser variant used by
// image-worker.ts). readImages: MagickReadSettings{format:Psd, frameCount:1} (psd is
// non-animated), ping/read, validateFrames caps assumed (4096/12.5MP/48 frames),
// autoOrient, ICC->sRGB transform if icc profile else set sRGB if needed, resetPage,
// strip, depth=8. prepareOutput jpg: backgroundColor=White, alpha=Remove,
// quality = typed ?? 92. resizeConversion: scale=min(width/w,height/h), Lanczos.
// Also replicated: identify() psd branch (8BPS, version 1, depth 8 at bytes 22-23,
// color mode 3 at bytes 24-25) and variantError() psd rules.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, ResourceLimits, MagickGeometry, FilterType, AlphaAction, MagickColors } from '@imagemagick/magick-wasm';

const log = (...a) => console.log(...a);
const srgbSrc = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbProfile = srgbSrc.match(/"([^"]+)"/)[1];
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
try { ResourceLimits.width = 4096n; ResourceLimits.height = 4096n; ResourceLimits.listLength = 49n; ResourceLimits.area = 12500000n; ResourceLimits.disk = 0n; ResourceLimits.memory = 176n * 1024n * 1024n; ResourceLimits.maxMemoryRequest = 100n * 1024n * 1024n; } catch (e) { log('limits fail', e.message); }
log('init x86 (browser variant) OK');

// --- replicate identify() psd branch + variantError() psd branches ---
function identifyPsd(bytes) {
  if (bytes.length < 26) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
  if (ascii(0, 4) === '8BPS' && view.getUint16(4) === 1 && view.getUint16(22) === 8 && view.getUint16(24) === 3) return 'psd';
  return undefined;
}
function variantPsd(bytes, filename) {
  if (bytes.length >= 4) {
    const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
    if (ascii(0, 4) === '8BPS') return 'psdVariant';
  }
  if (filename !== undefined && /\.psd$/i.test(filename)) return 'psdVariant';
  return undefined;
}
function header(bytes, label) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
  log(`${label} header: sig=${ascii(0, 4)} version=${view.getUint16(4)} channels=${view.getUint16(12)} height=${view.getUint32(14)} width=${view.getUint32(18)} depth=${view.getUint16(22)} colorMode=${view.getUint16(24)}`);
  log(`${label} sections: colorModeDataLen=${view.getUint32(26)} imageResourcesLen=${view.getUint32(30)} layerMaskLen=${view.getUint32(34)}`);
  const lmStart = 38 + view.getUint32(26) + view.getUint32(30);
  if (lmStart + 8 <= bytes.length) {
    log(`${label} layerMask sig=${ascii(lmStart, 4)} layerInfoLen=${view.getUint32(lmStart + 4)}`);
    const liStart = lmStart + 8;
    if (ascii(liStart, 4) === '8BIM') {
      const signed = view.getInt16(liStart + 4);
      log(`${label} layerInfo sig=8BIM rawLayerCountSigned=${signed} |count|=${Math.abs(signed)} negativeMeansAlphaFirst=${signed < 0}`);
    }
  }
  log(`${label} identifyPsd=${identifyPsd(bytes)} variantPsd(.psd name)=${variantPsd(bytes, 'x.psd')}`);
}

function describeImg(img, i) {
  let page = {};
  try { page = { w: img.page.width, h: img.page.height, x: img.page.x, y: img.page.y }; } catch {}
  let extra = {};
  for (const k of ['label', 'filename', 'format']) { try { if (img[k] !== undefined) extra[k] = String(img[k]); } catch {} }
  log(`  img[${i}] ${img.width}x${img.height} depth=${img.depth} alpha=${String(img.alpha)} colorSpace=${String(img.colorSpace)} profiles=${JSON.stringify(img.profileNames)} page=${JSON.stringify(page)} ${JSON.stringify(extra)}`);
}

function normalize(images) {
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
    } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
    image.resetPage(); image.strip(); image.depth = 8;
  }
}

async function report(label, out, points) {
  const meta = await sharp(out).metadata();
  log(` ${label}: bytes=${out.length} meta=${JSON.stringify({ format: meta.format, width: meta.width, height: meta.height, hasAlpha: meta.hasAlpha, channels: meta.channels, space: meta.space, hasProfile: meta.hasProfile, exif: !!meta.exif, icc: !!meta.icc })}`);
  const raw = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const p = (x, y) => { const o = (y * raw.info.width + x) * 4; return [...raw.data.subarray(o, o + 4)]; };
  for (const [x, y] of points) log(`   pixel (${x},${y})`, p(x, y));
  return out;
}

function toJpg(images, quality) {
  const img = images[0];
  img.backgroundColor = MagickColors.White;
  img.alpha(AlphaAction.Remove);
  img.quality = quality ?? 92;
  let out; img.write(MagickFormat.Jpeg, (b) => { out = Uint8Array.from(b); });
  return out;
}
function toPngRaw(images) {
  let out; images[0].write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); });
  return out;
}

const psdPath = fileURLToPath(new URL('../../tests/fixtures/image-tools/layers.psd', import.meta.url));
const bytes = new Uint8Array(await readFile(psdPath));
log('layers.psd bytes', bytes.length);
header(bytes, 'fixture');
try { log('sharp psd meta', JSON.stringify(await sharp(bytes).metadata())); } catch (e) { log('sharp psd fail', e.message); }

// --- tool-path read: frameCount 1 ---
log('\nTOOL-PATH READ (frameCount:1)');
{
  const settings = new MagickReadSettings({ format: MagickFormat.Psd, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  log(` ping count=${images.length}`);
  images.read(bytes, settings);
  log(` read count=${images.length}`);
  images.forEach((img, i) => describeImg(img, i));
  normalize(images);
  log(' after normalize:');
  images.forEach((img, i) => describeImg(img, i));
  const png = toPngRaw(images);
  await writeFile(fileURLToPath(new URL('./layers-composite.png', import.meta.url)), png);
  await report('composite PNG (pre-JPG flatten, alpha kept)', png, [[8, 12], [24, 12], [40, 12], [0, 0], [47, 23]]);
  images.dispose?.();
}
// --- unbounded read: what does Magick return for PSD layers? ---
log('\nUNBOUNDED READ (no frameCount)');
{
  const settings = new MagickReadSettings({ format: MagickFormat.Psd });
  const images = MagickImageCollection.create();
  try {
    images.read(bytes, settings);
    log(` read count=${images.length}`);
    images.forEach((img, i) => describeImg(img, i));
    // sample each frame to PNG bytes length via sharp on tiny encode? encode frame0/others to PNG and sample
    for (let i = 0; i < images.length; i++) {
      let out; images[i].write(MagickFormat.Png, (b) => { out = Uint8Array.from(b); });
      const meta = await sharp(out).metadata();
      log(`  frame${i} png bytes=${out.length} ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha}`);
    }
  } catch (e) { log(' unbounded read FAIL', e.message); }
  images.dispose?.();
}
// --- JPG encodes from tool-path composite ---
const POINTS = [[8, 12], [24, 12], [40, 12], [0, 0], [47, 23]];
async function freshToolRead() {
  const settings = new MagickReadSettings({ format: MagickFormat.Psd, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  images.read(bytes, settings);
  normalize(images);
  return images;
}
{
  const images = await freshToolRead();
  const out = toJpg(images, undefined);
  await writeFile(fileURLToPath(new URL('./layers-default.jpg', import.meta.url)), out);
  await report('JPG DEFAULT (blank quality -> 92)', out, POINTS);
  images.dispose?.();
}
for (const q of [100, 80, 50]) {
  const images = await freshToolRead();
  const out = toJpg(images, q);
  await writeFile(fileURLToPath(new URL(`./layers-q${q}.jpg`, import.meta.url)), out);
  await report(`JPG quality ${q}`, out, POINTS);
  images.dispose?.();
}
{
  const images = await freshToolRead();
  const img = images[0];
  img.resize(new MagickGeometry(24, 12), FilterType.Lanczos); img.resetPage();
  const out = toJpg(images, undefined);
  await writeFile(fileURLToPath(new URL('./layers-width24.jpg', import.meta.url)), out);
  await report('JPG WIDTH24 default quality', out, [[4, 6], [23, 6]]);
  images.dispose?.();
}
// --- PSD write support check (honest) ---
log('\nPSD WRITE CHECK');
{
  const images = await freshToolRead();
  try {
    let out; images[0].write(MagickFormat.Psd, (b) => { out = Uint8Array.from(b); });
    log(` single-image PSD write OK bytes=${out.length}`);
    header(out, 'written-single');
    await writeFile(fileURLToPath(new URL('./written-single.psd', import.meta.url)), out);
  } catch (e) { log(' single-image PSD write FAIL', e.message); }
  images.dispose?.();
}
{
  const settings = new MagickReadSettings({ format: MagickFormat.Psd });
  const images = MagickImageCollection.create();
  try {
    images.read(bytes, settings);
    let out; images.write(MagickFormat.Psd, (b) => { out = Uint8Array.from(b); });
    log(` collection PSD write OK bytes=${out.length} frames=${images.length}`);
    header(out, 'written-collection');
    await writeFile(fileURLToPath(new URL('./written-collection.psd', import.meta.url)), out);
  } catch (e) { log(' collection PSD write FAIL', e.message); }
  images.dispose?.();
}
// --- header variants (identify gate) ---
log('\nHEADER VARIANTS');
function variant(label, mutate) {
  const copy = Uint8Array.from(bytes);
  mutate(copy);
  header(copy, label);
}
variant('depth16', (b) => { const v = new DataView(b.buffer); v.setUint16(22, 16); });
variant('cmyk-mode4', (b) => { const v = new DataView(b.buffer); v.setUint16(24, 4); });
variant('psb-version2', (b) => { const v = new DataView(b.buffer); v.setUint16(4, 2); });
variant('width4097-headerOnly', (b) => { const v = new DataView(b.buffer); v.setUint32(18, 4097); });
log('non-psd named .psd variantPsd =', variantPsd(new TextEncoder().encode('not a psd at all'), 'notes.psd'), 'identifyPsd =', identifyPsd(new TextEncoder().encode('not a psd at all')));
// ping patched-width only (no full decode): does ping return 4097 dims under worker limits?
{
  const copy = Uint8Array.from(bytes);
  new DataView(copy.buffer).setUint32(18, 4097);
  const settings = new MagickReadSettings({ format: MagickFormat.Psd, frameCount: 1 });
  const images = MagickImageCollection.create();
  try {
    images.ping(copy, settings);
    log(`width4097 ping OK count=${images.length} dims=${images[0]?.width}x${images[0]?.height} (validateFrames would throw dimensions: width>4096)`);
  } catch (e) { log('width4097 ping THREW:', e.message, '(worker classify: limit-like? check message)'); }
  images.dispose?.();
}
// corrupted body with intact header: Magick read outcome (worker: readImages throw -> outer catch)
{
  const copy = Uint8Array.from(bytes);
  copy.fill(0, 100, 200);
  const settings = new MagickReadSettings({ format: MagickFormat.Psd, frameCount: 1 });
  const images = MagickImageCollection.create();
  try {
    images.ping(copy, settings);
    log(`corrupt-body ping OK count=${images.length} dims=${images[0]?.width}x${images[0]?.height}`);
    images.read(copy, settings);
    log(`corrupt-body read OK count=${images.length}`);
  } catch (e) { log('corrupt-body THREW:', e.message); }
  images.dispose?.();
}
log('\ndone');
