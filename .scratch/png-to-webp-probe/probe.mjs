// Probe: png-to-webp at tool defaults via code-equivalent path.
// State: replicates src/tools/image/image-codecs.ts readImages() + convert()/encode()/prepareOutput()
// for from='png', to='webp', using repo @imagemagick/magick-wasm 0.0.46 x86 build
// (initializeImageMagick + dist/x86/magick.wasm = browser variant used by image-worker.ts).
// readImages: MagickReadSettings{format:Png, frameCount:1}, ping/read, validate (4096/12.5MP assumed checked),
//   autoOrient, ICC->sRGB transform if icc profile else set sRGB if needed, resetPage, strip, depth=8.
// prepareOutput webp: quality = typed ?? 100; define lossless = (quality===undefined); define method=3.
// resizeConversion: scale=min(width/w,height/h), Lanczos, resetPage (probed width=24 case).
// APNG: replicate identify() chunk scan: PNG sig then acTL before IDAT => throw 'sequence'.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, ResourceLimits, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

const srgbSrc = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbProfile = srgbSrc.match(/"([^"]+)"/)[1];
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
try { ResourceLimits.width = 4096n; ResourceLimits.height = 4096n; ResourceLimits.listLength = 49n; ResourceLimits.area = 12500000n; ResourceLimits.disk = 0n; ResourceLimits.memory = 176n * 1024n * 1024n; ResourceLimits.maxMemoryRequest = 100n * 1024n * 1024n; } catch (e) { console.log('limits fail', e.message); }

function identifyPng(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
  if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) {
    for (let offset = 8; offset + 12 <= bytes.length;) {
      const length = view.getUint32(offset); const type = ascii(offset + 4, 4);
      if (type === 'acTL') throw new Error('sequence');
      if (type === 'IDAT') return 'png';
      offset += 12 + length;
    }
  }
  return undefined;
}

async function load(path) {
  const bytes = new Uint8Array(await readFile(path));
  console.log('\nFILE', path, 'bytes', bytes.length, 'identify=', (() => { try { return identifyPng(bytes); } catch (e) { return 'THROW:' + e.message; } })());
  try { console.log(' sharp meta', JSON.stringify(await sharp(bytes).metadata())); } catch(e){ console.log(' sharp meta err', e.message)}
  const settings = new MagickReadSettings({ format: MagickFormat.Png, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings); images.read(bytes, settings);
  for (const image of images) {
    console.log(' magick before', image.width, image.height, 'alpha=', String(image.alpha), 'depth', image.depth, 'profiles', image.profileNames, 'colorSpace', String(image.colorSpace));
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
    } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
    image.resetPage(); image.strip(); image.depth = 8;
  }
  return images;
}

async function toWebp(images, quality) {
  const img = images[0];
  img.quality = quality ?? 100;
  img.settings.setDefine(MagickFormat.WebP, 'lossless', quality === undefined);
  img.settings.setDefine(MagickFormat.WebP, 'method', 3);
  let out; img.write(MagickFormat.WebP, (b) => { out = Uint8Array.from(b); });
  return out;
}

async function report(label, out, points) {
  const meta = await sharp(out).metadata();
  console.log(` ${label}: bytes=${out.length} meta=${JSON.stringify({format:meta.format,width:meta.width,height:meta.height,hasAlpha:meta.hasAlpha,channels:meta.channels,space:meta.space})}`);
  const raw = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const p = (x, y) => { const o = (y * raw.info.width + x) * 4; return [...raw.data.subarray(o, o + 4)]; };
  for (const [x,y] of points) console.log(`   pixel (${x},${y})`, p(x,y));
  // distinct
  const colors = new Set(); const alphas = new Set();
  for (let i=0;i<raw.data.length;i+=4){ colors.add([...raw.data.subarray(i,i+4)].join(',')); alphas.add(raw.data[i+3]); }
  console.log(`   distinctRGBA=${colors.size} ${[...colors].slice(0,8).join(' | ')} alphas=${[...alphas].join(',')}`);
  return out;
}

const redPath = fileURLToPath(new URL('../../tests/fixtures/red-and-transparent.png', import.meta.url));
const scenePath = fileURLToPath(new URL('../../tests/fixtures/image-tools/scene.png', import.meta.url));
const apngPath = fileURLToPath(new URL('../../tests/fixtures/image-tools/motion-apng.png', import.meta.url));

// APNG check
{
  const b = new Uint8Array(await readFile(apngPath));
  try { console.log('\nAPNG identify:', identifyPng(b)); } catch(e){ console.log('\nAPNG identify THROWS:', e.message, '(=> sequence message in imageMessages)'); }
  // list chunks
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength); const ascii=(o,s)=>String.fromCharCode(...b.subarray(o,o+s));
  let off=8; const chunks=[]; while(off+12<=b.length){ const len=view.getUint32(off), type=ascii(off+4,4); chunks.push(`${type}(${len})`); if(type==='IEND')break; off+=12+len; }
  console.log(' APNG chunks:', chunks.join(' '));
  const b2 = new Uint8Array(await readFile(redPath)); let off2=8; const c2=[]; const v2=new DataView(b2.buffer,b2.byteOffset,b2.byteLength); const a2=(o,s)=>String.fromCharCode(...b2.subarray(o,o+s)); while(off2+12<=b2.length){ const len=v2.getUint32(off2), type=a2(off2+4,4); c2.push(`${type}(${len})`); if(type==='IEND')break; off2+=12+len; } console.log(' red chunks:', c2.join(' '));
}

// red-and-transparent default (blank)
{
  const images = await load(redPath);
  const out = await toWebp(images, undefined);
  await writeFile(fileURLToPath(new URL('./red-and-transparent-default.webp', import.meta.url)), out);
  await report('red DEFAULT blank-lossless', out, [[0,0],[8,12],[23,12],[24,12],[40,12],[47,12],[47,23]]);
  images.dispose?.();
}
for (const q of [92, 100, 80]) {
  const images = await load(redPath);
  const out = await toWebp(images, q);
  await writeFile(fileURLToPath(new URL(`./red-and-transparent-q${q}.webp`, import.meta.url)), out);
  await report(`red quality ${q} (typed=lossy)`, out, [[8,12],[24,12],[40,12]]);
  images.dispose?.();
}
// red width 24 default
{
  const images = await load(redPath); const img = images[0];
  // resizeConversion: width 24 only => scale 24/48=0.5 => 24x12 Lanczos
  img.resize(new MagickGeometry(24, 12), FilterType.Lanczos); img.resetPage();
  const out = await toWebp(images, undefined);
  await report('red WIDTH24 default', out, [[4,6],[12,6],[23,6]]);
  images.dispose?.();
}
// scene default + typed
{
  const images = await load(scenePath);
  const out = await toWebp(images, undefined);
  await writeFile(fileURLToPath(new URL('./scene-default.webp', import.meta.url)), out);
  await report('scene DEFAULT blank-lossless', out, [[0,0],[24,12],[47,23],[60,40],[119,79]]);
  images.dispose?.();
}
for (const q of [92, 80]) {
  const images = await load(scenePath);
  const out = await toWebp(images, q);
  await writeFile(fileURLToPath(new URL(`./scene-q${q}.webp`, import.meta.url)), out);
  await report(`scene quality ${q}`, out, [[0,0],[24,12],[47,23],[60,40]]);
  images.dispose?.();
}
console.log('\ndone');
