import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Mirror of src/tools/image/image-codecs.ts for bmp->webp (verified by reading):
// identify: 'BM' && length>54 -> 'bmp' (no depth/compression gate in identify)
// readImages: format Bmp, frameCount 1 (bmp not animated), ping -> validateFrames
//   (checkDimensions 4096/side, 12.5MP) -> read -> validate; per image autoOrient();
//   icc? transformColorSpace(srgb) : colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert: single image -> resizeConversion (fit-inside Lanczos, blank=no-op,
//   optionalDimension int 1..4096 else 'settings'; optionalQuality int 1..100 else 'settings')
// encode -> prepareOutput(webp): image.quality = quality ?? 100;
//   setDefine(WebP,'lossless', quality===undefined); setDefine(WebP,'method',3);
//   NO alpha removal for webp (only jpg removes alpha).
// verifyOutput: identify(bytes)===to else 'encode'.
// Equivalence: Node uses repo x86 magick.wasm; browser worker uses same WASM code path.
// Byte-equality in browser is a Chromium test assertion, not proven identical across runtimes
// (same rationale as avif-to-webp spec) -> chromium-strict gating for exact byte lengths/equality.

const RED=[220,36,34,255], BLUE=[34,84,220,255], GREEN=[36,180,90,255], PURPLE=[120,50,160,255], AMBER=[240,200,40,255];
const ABANDS=[[220,36,34,255],[34,84,220,255],[36,180,90,128],[0,0,0,0]];

const W=64,H=32;
// logical expected raw RGBA for bands.bmp (24-bit, opaque)
function expectedBands(){
  const raw=Buffer.alloc(W*H*4);
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    const c = x<16?RED : x<32?BLUE : x<48?(y<16?GREEN:PURPLE) : AMBER;
    raw.set(c,(y*W+x)*4);
  }
  return raw;
}
function expectedAlpha(){
  const raw=Buffer.alloc(W*H*4);
  for(let y=0;y<H;y++) for(let x=0;x<W;x++) raw.set(ABANDS[Math.floor(x/16)],(y*W+x)*4);
  return raw;
}

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK', wasm.length);

function pxAt(buf, info, x, y){ const o=(y*info.width+x)*info.channels; return [...buf.subarray(o,o+4)]; }
async function samples(label, buffer, points){
  const r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'info', JSON.stringify(r.info));
  for (const [x,y] of points) console.log(' ', label, `${x},${y}`, pxAt(r.data,r.info,x,y));
  return r;
}
async function deviation(label, expectedRaw, outBuf){
  const b = await sharp(outBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let max=0,sum=0,n=0; const perCh=[0,0,0,0]; let maxAlpha=0;
  // expectedRaw is RGBA at same dims as b (caller ensures)
  for(let i=0;i<b.data.length;i++){ const d=Math.abs(expectedRaw[i]-b.data[i]); if(d>max)max=d; sum+=d; n++; const ch=i%4; if(d>perCh[ch])perCh[ch]=d; if(ch===3&&d>maxAlpha)maxAlpha=d; }
  console.log(label, 'vs logical maxAbsDiff', max, 'perChannel RGBA', perCh, 'meanAbs', (sum/n).toFixed(4), 'maxAlpha', maxAlpha, 'dims', b.info.width+'x'+b.info.height);
  return {max, mean: sum/n, perCh, maxAlpha};
}
function riffInfo(buf,label){
  console.log(label,'bytes',buf.length,'riff',buf.subarray(0,4).toString('ascii'),buf.subarray(8,12).toString('ascii'),'chunk@12',buf.subarray(12,16).toString('ascii'),'chunk@20(if VP8X @20?)',buf.subarray(20,24).toString('ascii'),'meta via sharp below');
  // walk chunks
  let off=12; const chunks=[];
  while(off+8<=buf.length){ const tag=buf.subarray(off,off+4).toString('ascii'); const sz=buf.readUInt32LE(off+4); chunks.push(`${tag}:${sz}`); off+=8+sz+(sz%2); }
  console.log(label,'chunks',chunks.join(' '));
}

function checkDims(w,h){ if(w<1||h<1||w>4096||h>4096||w*h>12500000) throw new Error('dimensions'); }

function magickConvert(bytes, {width, quality, label}={}) {
  const settings = new MagickReadSettings({ format: MagickFormat.Bmp, frameCount: 1 });
  const images = MagickImageCollection.create();
  try {
    images.ping(new Uint8Array(bytes), settings);
    const p=images[0];
    console.log(`${label}: ping len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${p.colorSpace} hasAlpha=${p.hasAlpha} profiles=${JSON.stringify(p.profileNames)}`);
    checkDims(p.width,p.height);
    images.read(new Uint8Array(bytes), settings);
    for (const image of images) {
      image.autoOrient();
      if (image.profileNames.includes('icc')) {
        const profile = Uint8Array.from(atob(srgbProfile), (b)=>b.charCodeAt(0));
        image.transformColorSpace(new ColorProfile(profile));
      } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
      image.resetPage(); image.strip(); image.depth = 8;
    }
    const image = images[0];
    console.log(`${label}: decoded ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha}`);
    if (width !== undefined) {
      const scale = Math.min(width / image.width, Infinity);
      const tw = Math.max(1, Math.round(image.width*scale)), th = Math.max(1, Math.round(image.height*scale));
      image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
      console.log(`${label}: resize width=${width} -> ${tw}x${th} Lanczos`);
    }
    image.quality = quality ?? 100;
    image.settings.setDefine(MagickFormat.WebP, 'lossless', quality === undefined);
    image.settings.setDefine(MagickFormat.WebP, 'method', 3);
    console.log(`${label}: prepareOutput quality-field=${quality} -> image.quality=${image.quality} lossless=${quality===undefined} method=3`);
    let out; image.write(MagickFormat.WebP, (b)=>{ out = Uint8Array.from(b); });
    return Buffer.from(out);
  } finally { images.dispose(); }
}

const bands = await readFile(fileURLToPath(new URL('../../tests/fixtures/examples/bmp-to-webp/bands.bmp', import.meta.url)));
const bandsAlpha = await readFile(fileURLToPath(new URL('../../tests/fixtures/examples/bmp-to-webp/bands-alpha.bmp', import.meta.url)));
const padded = await readFile(fileURLToPath(new URL('../../tests/fixtures/examples/bmp-to-webp/padded.bmp', import.meta.url)));
console.log('bands.bmp', bands.length, bands.subarray(0,2).toString('ascii'), 'w', bands.readInt32LE(18), 'h', bands.readInt32LE(22), 'bpp', bands.readUInt16LE(28));
console.log('bands-alpha.bmp', bandsAlpha.length, 'dib', bandsAlpha.readUInt32LE(14), 'bpp', bandsAlpha.readUInt16LE(28));
console.log('padded.bmp', padded.length, 'w', padded.readInt32LE(18), 'h', padded.readInt32LE(22), 'bpp', padded.readUInt16LE(28));
// sharp cannot decode BMP
try { console.log('sharp BMP meta', JSON.stringify(await sharp(bands).metadata())); } catch(e){ console.log('sharp cannot decode BMP:', e.message.slice(0,120)); }

const expBands = expectedBands();
const expAlpha = expectedAlpha();

// blank bands
{
  const out = magickConvert(bands, {label:'bands-blank'});
  await writeFile(fileURLToPath(new URL('./bands-magick.webp', import.meta.url)), out);
  riffInfo(out,'bands-blank WebP'); console.log(' meta', JSON.stringify(await sharp(out).metadata()));
  await samples('bands-blank', out, [[8,8],[24,8],[40,8],[40,24],[56,8],[0,0],[63,31],[15,16],[16,16]]);
  await deviation('bands-blank lossless', expBands, out);
}
// width32 blank
{
  const out = magickConvert(bands, {width:32, label:'bands-w32-blank'});
  await writeFile(fileURLToPath(new URL('./bands-magick-w32.webp', import.meta.url)), out);
  riffInfo(out,'bands-w32 WebP'); console.log(' meta', JSON.stringify(await sharp(out).metadata()));
  await samples('bands-w32', out, [[4,4],[12,4],[20,4],[28,4],[20,12],[4,8]]);
}
// quality 75 bands
for (const q of [75,100]) {
  const out = magickConvert(bands, {quality:q, label:`bands-q${q}`});
  await writeFile(fileURLToPath(new URL(`./bands-magick-q${q}.webp`, import.meta.url)), out);
  riffInfo(out,`bands-q${q} WebP`); console.log(' meta', JSON.stringify(await sharp(out).metadata()));
  await samples(`bands-q${q}`, out, [[8,8],[24,8],[40,8],[40,24],[56,8],[15,16],[16,16],[47,16],[48,16]]);
  await deviation(`bands-q${q} lossy`, expBands, out);
  // interior-only deviation: centres
}
// alpha blank
{
  const out = magickConvert(bandsAlpha, {label:'alpha-blank'});
  await writeFile(fileURLToPath(new URL('./bands-alpha-magick.webp', import.meta.url)), out);
  riffInfo(out,'alpha-blank WebP'); console.log(' meta', JSON.stringify(await sharp(out).metadata()));
  await samples('alpha-blank', out, [[8,16],[24,16],[40,16],[56,16],[15,16],[48,16]]);
  await deviation('alpha-blank lossless', expAlpha, out);
}
// alpha quality75
{
  const out = magickConvert(bandsAlpha, {quality:75, label:'alpha-q75'});
  await writeFile(fileURLToPath(new URL('./bands-alpha-magick-q75.webp', import.meta.url)), out);
  riffInfo(out,'alpha-q75 WebP'); console.log(' meta', JSON.stringify(await sharp(out).metadata()));
  await samples('alpha-q75', out, [[8,16],[24,16],[40,16],[56,16],[15,16],[48,16]]);
  await deviation('alpha-q75 lossy', expAlpha, out);
}
// padded blank
{
  const out = magickConvert(padded, {label:'padded-blank'});
  riffInfo(out,'padded-blank WebP'); console.log(' meta', JSON.stringify(await sharp(out).metadata()));
  await samples('padded-blank', out, [[0,0],[4,0],[0,2],[4,2],[2,1]]);
}
// over-cap 4097 wide
function wideBmp(){
  const width=4097,height=4,stride=Math.floor((24*width+31)/32)*4;
  const buffer=Buffer.alloc(54+stride*height,255);
  buffer.write('BM',0,'ascii'); buffer.writeUInt32LE(buffer.length,2); buffer.writeUInt32LE(54,10);
  buffer.writeUInt32LE(40,14); buffer.writeInt32LE(width,18); buffer.writeInt32LE(height,22);
  buffer.writeUInt16LE(1,26); buffer.writeUInt16LE(24,28); buffer.writeUInt32LE(2835,38); buffer.writeUInt32LE(2835,42);
  return buffer;
}
console.log('\nwide4097 bytes', wideBmp().length);
try { magickConvert(wideBmp(), {label:'wide4097'}); console.log(' wide: NO ERROR'); }
catch(e){ console.log(' wide4097 error:', e.message?.slice(0,300), 'related:', e.relatedErrors?.map(r=>r.message?.slice(0,200))); }
// bad bytes + truncated
console.log('\nbad bytes identify would be undefined -> invalid');
try { magickConvert(Buffer.from('not a bmp, just text........'), {label:'bad'}); console.log(' bad: NO ERROR'); }
catch(e){ console.log(' bad error:', e.message?.slice(0,300)); }
try { magickConvert(bands.subarray(0,100), {label:'truncated100'}); console.log(' trunc: NO ERROR'); }
catch(e){ console.log(' truncated100 error:', e.message?.slice(0,300), 'related:', e.relatedErrors?.map(r=>r.message?.slice(0,200))); }

console.log('\ndone');
