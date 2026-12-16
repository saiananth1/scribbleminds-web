// Probe: psd-to-webp via code-equivalent path mirroring src/tools/image/image-codecs.ts.
// readImages: format Psd, frameCount 1 (psd non-animated), ping+validate, read;
//   per image autoOrient(); icc? transform to sRGB profile : set sRGB if needed; resetPage(); strip(); depth=8.
// convert (single image): resizeConversion fit-inside Lanczos (blank=no-op), then prepareOutput(webp):
//   image.quality = quality ?? 100; setDefine(WebP,'lossless', quality===undefined); setDefine(WebP,'method',3);
//   NO alpha removal for webp.
// identify() psd gate: bytes>=26, '8BPS', version@4==1, depth@22==8, colorMode@24==3.
// variantError: '8BPS' prefix OR expected/filename .psd -> psdVariant.
// Equivalence limits: Node uses repo x86 magick.wasm (browser variant); sharp only decodes/measures.
// Browser byte-equality is a Playwright assertion proven later by the landing spec on Chromium, not here.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, ResourceLimits, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

const log = (...a) => console.log(...a);
const srgbSrc = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbProfile = srgbSrc.match(/"([^"]+)"/)[1];
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
try { ResourceLimits.width = 4096n; ResourceLimits.height = 4096n; ResourceLimits.listLength = 49n; ResourceLimits.area = 12500000n; ResourceLimits.disk = 0n; ResourceLimits.memory = 176n * 1024n * 1024n; ResourceLimits.maxMemoryRequest = 100n * 1024n * 1024n; } catch (e) { log('limits fail', e.message); }
log('init x86 OK wasmBytes=', wasm.length);

const psdPath = fileURLToPath(new URL('../../tests/fixtures/image-tools/layers.psd', import.meta.url));
const bytes = new Uint8Array(await readFile(psdPath));
function header(b, label) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const asc = (o, s) => String.fromCharCode(...b.subarray(o, o + s));
  log(`${label}: sig=${asc(0,4)} ver=${v.getUint16(4)} channels=${v.getUint16(12)} h=${v.getUint32(14)} w=${v.getUint32(18)} depth=${v.getUint16(22)} mode=${v.getUint16(24)} colorDataLen=${v.getUint32(26)} resLen=${v.getUint32(30)} layerMaskLen=${v.getUint32(34)} total=${b.length}`);
  const lm = 38 + v.getUint32(26) + v.getUint32(30);
  if (lm + 8 <= b.length) log(` ${label} layerMask sig=${asc(lm,4)} layerInfoLen=${v.getUint32(lm+4)}`);
}
header(bytes, 'fixture');
function identifyPsd(b) {
  if (b.length < 26) return undefined;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const asc = (o, s) => String.fromCharCode(...b.subarray(o, o + s));
  return (asc(0,4)==='8BPS' && v.getUint16(4)===1 && v.getUint16(22)===8 && v.getUint16(24)===3) ? 'psd' : undefined;
}
log('identifyPsd(fixture)=', identifyPsd(bytes));

// Unbounded read: what frames does Magick return? (composite vs layer L1)
log('\nUNBOUNDED READ');
{
  const settings = new MagickReadSettings({ format: MagickFormat.Psd });
  const images = MagickImageCollection.create();
  images.read(bytes, settings);
  log(' count=', images.length);
  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    let page = {}; try { page = { w: img.page.width, h: img.page.height, x: img.page.x, y: img.page.y }; } catch {}
    log(` frame${i} ${img.width}x${img.height} depth=${img.depth} alpha=${String(img.alpha)} hasAlpha=${img.hasAlpha} colorSpace=${String(img.colorSpace)} label=${img.label} page=${JSON.stringify(page)} profiles=${JSON.stringify(img.profileNames)}`);
    let out; img.write(MagickFormat.Png, (bb) => { out = Uint8Array.from(bb); });
    const raw = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const p = (x,y) => { const o=(y*raw.info.width+x)*4; return [...raw.data.subarray(o,o+4)]; };
    log(`  frame${i} pixels (8,12)=${p(8,12)} (24,12)=${p(24,12)} (40,12)=${p(40,12)}`);
    await writeFile(fileURLToPath(new URL(`./unbounded-frame${i}.png`, import.meta.url)), out);
  }
  images.dispose?.();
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
async function freshRead() {
  const settings = new MagickReadSettings({ format: MagickFormat.Psd, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  log(` ping frameCount1 len=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} alpha=${String(images[0].alpha)} hasAlpha=${images[0].hasAlpha} cs=${String(images[0].colorSpace)} profiles=${JSON.stringify(images[0].profileNames)} label=${images[0].label}`);
  images.read(bytes, settings);
  normalize(images);
  return images;
}
async function pixels(label, buf, points) {
  const meta = await sharp(buf).metadata();
  const r = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const p = (x,y) => { const o=(y*r.info.width+x)*4; return [...r.data.subarray(o,o+4)]; };
  log(` ${label} bytes=${buf.length} meta=${JSON.stringify({format:meta.format,width:meta.width,height:meta.height,hasAlpha:meta.hasAlpha,channels:meta.channels,space:meta.space})} chunk12=${buf.subarray(12,16).toString('ascii')} riff=${buf.subarray(0,4).toString('ascii')}/${buf.subarray(8,12).toString('ascii')}`);
  for (const [x,y] of points) log(`   pixel (${x},${y})=${p(x,y)}`);
  return r;
}
async function deviation(label, aBuf, bBuf) {
  const a = await sharp(aBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(bBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let max=0, maxAlpha=0; const per=[0,0,0,0]; let sum=0;
  for (let i=0;i<a.data.length;i++){ const d=Math.abs(a.data[i]-b.data[i]); if(d>max)max=d; const c=i%4; if(d>per[c])per[c]=d; if(c===3&&d>maxAlpha)maxAlpha=d; sum+=d; }
  log(` ${label} max=${max} maxAlpha=${maxAlpha} perChannelRGBA=${per} meanAbs=${(sum/a.data.length).toFixed(4)} dimsEq=${a.info.width===b.info.width&&a.info.height===b.info.height}`);
  return {max,maxAlpha,per};
}
function toWebp(images, quality) {
  const img = images[0];
  img.quality = quality ?? 100;
  img.settings.setDefine(MagickFormat.WebP, 'lossless', quality === undefined);
  img.settings.setDefine(MagickFormat.WebP, 'method', 3);
  log(` prepareOutput quality-field=${quality} -> quality=${img.quality} lossless=${quality===undefined}`);
  let out; img.write(MagickFormat.WebP, (bb) => { out = Uint8Array.from(bb); });
  return Buffer.from(out);
}

// Composite reference PNG from tool-path read (frameCount 1, normalized) - decoded PSD baseline
let compositePng;
{
  const images = await freshRead();
  log('TOOL-PATH composite (normalized, pre-encode) -> PNG baseline');
  let out; images[0].write(MagickFormat.Png, (bb) => { out = Uint8Array.from(bb); });
  compositePng = Buffer.from(out);
  await writeFile(fileURLToPath(new URL('./composite.png', import.meta.url)), compositePng);
  await pixels('compositePNG', compositePng, [[8,12],[24,12],[40,12],[0,0],[47,23],[23,12]]);
  images.dispose?.();
}

const PTS = [[8,12],[40,12],[0,0]]; const EDGE=[[23,12],[24,12],[47,23]];
{
  const images = await freshRead();
  const out = toWebp(images, undefined);
  await writeFile(fileURLToPath(new URL('./layers-lossless.webp', import.meta.url)), out);
  await pixels('WEBP blank(124 lossless)', out, [...PTS, ...EDGE]);
  await deviation('blank lossless vs compositePNG', compositePng, out);
  images.dispose?.();
}
{
  const images = await freshRead();
  const img = images[0];
  img.resize(new MagickGeometry(24,12), FilterType.Lanczos); img.resetPage();
  const out = toWebp(images, undefined);
  await writeFile(fileURLToPath(new URL('./layers-w24-lossless.webp', import.meta.url)), out);
  await pixels('WEBP width24 blank', out, [[4,6],[12,6],[23,6],[0,0]]);
  images.dispose?.();
}
for (const q of [75, 100]) {
  const images = await freshRead();
  const out = toWebp(images, q);
  await writeFile(fileURLToPath(new URL(`./layers-q${q}.webp`, import.meta.url)), out);
  await pixels(`WEBP q${q}`, out, [...PTS, ...EDGE]);
  await deviation(`q${q} vs compositePNG`, compositePng, out);
  images.dispose?.();
}
// Header variants vs identify gate
log('\nHEADER VARIANTS (identifyPsd)');
for (const [label, off, val, kind] of [['depth16',22,16,'u16'],['cmyk-mode4',24,4,'u16'],['psb-ver2',4,2,'u16'],['gray-mode1',24,1,'u16']]) {
  const copy = Uint8Array.from(bytes);
  const v = new DataView(copy.buffer); v.setUint16(off, val);
  log(` ${label}: identify=${identifyPsd(copy)} (8BPS prefix still true -> variantError psdVariant)`);
}
{
  const copy = Uint8Array.from(bytes); new DataView(copy.buffer).setUint32(18, 4097);
  log(` width4097 headerOnly: identify=${identifyPsd(copy)} (passes gate; caps checked at ping/validate)`);
  const settings = new MagickReadSettings({ format: MagickFormat.Psd, frameCount: 1 });
  const images = MagickImageCollection.create();
  try { images.ping(copy, settings); log(`  width4097 ping OK len=${images.length} ${images[0]?.width}x${images[0]?.height} -> validateFrames checkDimensions would throw dimensions`); }
  catch(e){ log('  width4097 ping THREW:', e.message); }
  images.dispose?.();
}
log('non-psd named .psd: identify=', identifyPsd(new TextEncoder().encode('not a psd at all')), 'variantError(expected=psd)=psdVariant by code line 114');
log('\ndone');
