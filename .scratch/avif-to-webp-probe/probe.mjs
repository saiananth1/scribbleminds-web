import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Mirror of src/tools/image/image-codecs.ts for avif->webp:
// readImages: format Avif, frameCount 1 (animated only for gif/webp input), ping+validate, read;
//   per image autoOrient(); icc? transformColorSpace(srgbProfile) : colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert single image: resizeConversion (fit-inside Lanczos, blank=no-op), encode -> prepareOutput(webp):
//   image.quality = quality ?? 100; setDefine(WebP,'lossless', quality===undefined); setDefine(WebP,'method',3);
//   NO alpha removal for webp (only jpg removes alpha).
// Equivalence limits: Node uses repo x86 magick.wasm bytes; sharp only creates fixture and decodes/measures outputs.
// Browser worker uses same WASM code path but byte-equality in browser is a test assertion, not proven here.

const W = 64, H = 32;
const bands = [[220,36,34,255],[34,84,220,255],[36,180,90,128],[0,0,0,0]];
const raw = Buffer.alloc(W*H*4);
for (let y=0;y<H;y++) for (let x=0;x<W;x++) raw.set(bands[Math.floor(x/16)], (y*W+x)*4);

const avif = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).avif({ lossless: true }).toBuffer();
await writeFile(fileURLToPath(new URL('./bands.avif', import.meta.url)), avif);
console.log('fixture method sharp .avif({lossless:true}) from raw RGBA bands');
console.log('AVIF bytes', avif.length, 'brand@8', avif.subarray(8,12).toString('ascii'));
console.log('AVIF sharp meta', JSON.stringify(await sharp(avif).metadata()));
console.log('same as png fixture bytes?', avif.equals(await readFile(fileURLToPath(new URL('../../tests/fixtures/examples/avif-to-png/bands.avif', import.meta.url)))));

function px(buf, info, x, y){ const o=(y*info.width+x)*info.channels; return [...buf.subarray(o,o+4)]; }
async function samples(label, buffer, points){
  const r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'raw info', JSON.stringify(r.info));
  for (const [x,y] of points) console.log(' ', label, `pixel ${x},${y}`, px(r.data, r.info, x, y));
  return r;
}
async function deviation(label, aBuf, bBuf){
  const a = await sharp(aBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(bBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let max=0, sum=0, n=0, maxAlpha=0;
  const perCh=[0,0,0,0];
  for(let i=0;i<a.data.length;i++){ const d=Math.abs(a.data[i]-b.data[i]); if(d>max)max=d; sum+=d; n++; const ch=i%4; if(d>perCh[ch])perCh[ch]=d; }
  console.log(label, 'vs AVIF maxAbsDiff(all ch)', max, 'perChannel RGBA', perCh, 'meanAbs', (sum/n).toFixed(4), 'dimsEq', a.info.width===b.info.width && a.info.height===b.info.height);
  // unique colours in b
  const seen=new Set(); for(let i=0;i<b.data.length;i+=4) seen.add(`${b.data[i]},${b.data[i+1]},${b.data[i+2]},${b.data[i+3]}`);
  console.log(label, 'unique RGBA', seen.size, [...seen].slice(0,20));
  return {max, perCh};
}

const interior = [[8,16],[24,16],[40,16],[56,16],[8,4],[24,28],[40,4],[56,28]];
const edges = [[15,16],[16,16],[31,16],[32,16],[47,16],[48,16],[0,0],[63,31]];
await samples('AVIF-decoded(sharp)', avif, [...interior, ...edges]);

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK, bytes', wasm.length);

function magickConvert({width, quality} = {}) {
  const bytes = new Uint8Array(avif);
  const settings = new MagickReadSettings({ format: MagickFormat.Avif, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(` ping len=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} colorSpace=${images[0].colorSpace} profiles=${JSON.stringify(images[0].profileNames)} hasAlpha=${images[0].hasAlpha}`);
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b)=>b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
    } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(` decoded ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} profiles=${JSON.stringify(image.profileNames)}`);
  }
  const image = images[0];
  if (width !== undefined) {
    const scale = Math.min(width / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width*scale)), th = Math.max(1, Math.round(image.height*scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    console.log(` resize fit width=${width} -> ${tw}x${th} (Lanczos)`);
  }
  // prepareOutput webp exactly as coded
  image.quality = quality ?? 100;
  image.settings.setDefine(MagickFormat.WebP, 'lossless', quality === undefined);
  image.settings.setDefine(MagickFormat.WebP, 'method', 3);
  console.log(` prepareOutput webp quality-field=${quality} -> image.quality=${image.quality} lossless=${quality===undefined} method=3`);
  let out; image.write(MagickFormat.WebP, (b)=>{ out = Uint8Array.from(b); });
  images.dispose();
  return Buffer.from(out);
}

async function riffInfo(buf, label){
  console.log(label, 'bytes', buf.length, 'riff', buf.subarray(0,4).toString('ascii'), buf.subarray(8,12).toString('ascii'), 'firstChunk@12', buf.subarray(12,16).toString('ascii'), 'headerHex0-32', [...buf.subarray(0,32)].map(b=>b.toString(16).padStart(2,'0')).join(' '));
  console.log(label, 'meta', JSON.stringify(await sharp(buf).metadata()));
}

{ const out = magickConvert({}); await writeFile(fileURLToPath(new URL('./bands-magick.webp', import.meta.url)), out); riffInfo(out,'MAGICK WEBP blank-quality'); await samples('magick-WebP-blank', out, [...interior, ...edges]); await deviation('blank-quality lossless WebP', avif, out); }
{ const out = magickConvert({width:32}); await writeFile(fileURLToPath(new URL('./bands-magick-w32.webp', import.meta.url)), out); riffInfo(out,'MAGICK WEBP width32 blank'); await samples('magick-WebP-w32', out, [[4,8],[12,8],[20,8],[28,8],[4,4],[20,12],[28,12],[7,8],[8,8]]); }
for (const q of [75, 85, 50, 100]) {
  const out = magickConvert({quality:q});
  await writeFile(fileURLToPath(new URL(`./bands-magick-q${q}.webp`, import.meta.url)), out);
  riffInfo(out,`MAGICK WEBP quality=${q}`);
  await samples(`magick-WebP-q${q}`, out, [...interior, ...edges]);
  await deviation(`lossy q${q} WebP`, avif, out);
}
// dimension cap mirror note
console.log('done');
