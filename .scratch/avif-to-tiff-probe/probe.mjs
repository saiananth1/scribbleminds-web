import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, CompressionMethod } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Probe mirrors src/tools/image/image-codecs.ts for avif->tiff:
// readImages: MagickReadSettings{format:Avif, frameCount:1} ping+read, validateFrames caps
//   (4096px, 12.5MP); per image autoOrient(); icc? transform to bundled sRGB profile :
//   colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single-image: resizeConversion (Lanczos fit-inside-box; blank=no-op);
// encode -> prepareOutput(tiff): image.settings.compression = CompressionMethod.Zip ONLY
//   (no quality, no alpha removal/background); image.write(MagickFormat.Tiff).
// Equivalence limits: Node init with repo x86 magick.wasm bytes (same build worker loads);
//   sharp only creates AVIF fixture and decodes/measures outputs in Node. Browser Worker
//   vs Node mirror byte equality is asserted (or not) by the Playwright spec, not proven here.

const W = 64, H = 32;
const bands = [[220,36,34,255],[34,84,220,255],[36,180,90,128],[0,0,0,0]];
const raw = Buffer.alloc(W*H*4);
for (let y=0;y<H;y++) for (let x=0;x<W;x++) raw.set(bands[Math.floor(x/16)], (y*W+x)*4);

const avif = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).avif({ lossless: true }).toBuffer();
await writeFile(fileURLToPath(new URL('./bands.avif', import.meta.url)), avif);
console.log('fixture method: sharp .avif({lossless:true}) from raw RGBA bands (same as avif-to-png probe)');
console.log('AVIF bytes', avif.length, 'brand(8..12)', avif.subarray(8,12).toString('ascii'), 'ftyp size', avif.readUInt32BE(0));
console.log('AVIF sharp meta', JSON.stringify(await sharp(avif).metadata()));
const sibling = await readFile(fileURLToPath(new URL('../../tests/fixtures/examples/avif-to-png/bands.avif', import.meta.url)));
console.log('identical to tests/fixtures/examples/avif-to-png/bands.avif?', Buffer.compare(avif, sibling)===0, 'sibling bytes', sibling.length);

function px(buf, info, x, y){ const o=(y*info.width+x)*info.channels; return [...buf.subarray(o,o+info.channels)]; }
async function samples(label, buffer, points){
  const r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'raw info', JSON.stringify(r.info));
  for (const [x,y] of points) console.log(' ', label, `pixel ${x},${y}`, px(r.data, r.info, x, y));
  return r;
}
const interior = [[8,16],[24,16],[40,16],[56,16],[8,4],[24,28],[40,4],[56,28]];
const edges = [[15,16],[16,16],[31,16],[32,16],[47,16],[48,16],[0,0],[63,31]];
await samples('AVIF-decoded(sharp)', avif, [...interior, ...edges]);

function isoBrands(bytes) {
  const ascii = (o,s)=>Buffer.from(bytes.subarray(o,o+s)).toString('ascii');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 16 || ascii(4,4) !== 'ftyp') return undefined;
  const end = view.getUint32(0);
  if (end < 16 || end > Math.min(4096, bytes.length)) return undefined;
  const brands = [ascii(8,4)];
  for (let off = 16; off + 4 <= end; off += 4) brands.push(ascii(off,4));
  return brands;
}
console.log('fixture brands', isoBrands(avif));
{ const seq = Buffer.from(avif); seq.write('avis', 8, 'ascii');
  console.log('avis-patched brands', isoBrands(seq), 'sequence?', isoBrands(seq).some(b=>['avis','hevc','hevx','msf1'].includes(b))); }

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK, bytes', wasm.length, 'CompressionMethod.Zip =', CompressionMethod.Zip);

function surveyTiff(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  console.log(' TIFF header', Buffer.from(bytes.subarray(0,8)).toString('hex'), 'le=', le, 'magic=', le?view.getUint16(2,true):view.getUint16(2,false));
  let next = view.getUint32(4, le); let pages=0;
  while (next>=8 && next+2<=bytes.length && pages<10) {
    const count = view.getUint16(next, le); pages++;
    console.log(`  IFD${pages} @${next} entries=${count}`);
    for (let e=next+2; e<next+2+count*12; e+=12) {
      const tag=view.getUint16(e,le), type=view.getUint16(e+2,le), total=view.getUint32(e+4,le);
      let val;
      if (type===3) val = total<=2 ? [view.getUint16(e+8,le),view.getUint16(e+10,le)].slice(0,total) : (()=>{const at=view.getUint32(e+8,le); const a=[]; for(let i=0;i<total;i++)a.push(view.getUint16(at+i*2,le)); return a;})();
      else if (type===4) val=[view.getUint32(e+8,le)];
      else if (type===1||type===7) val=[view.getUint8(e+8)];
      else val=`type${type} total${total} raw@${view.getUint32(e+8,le)}`;
      const names={256:'ImageWidth',257:'ImageLength',258:'BitsPerSample',259:'Compression',262:'Photometric',273:'StripOffsets',277:'SamplesPerPixel',278:'RowsPerStrip',279:'StripByteCounts',284:'PlanarConfig',317:'Predictor',338:'ExtraSamples',339:'SampleFormat'};
      console.log(`    tag ${tag} ${names[tag]||''} =`, val);
    }
    next = view.getUint32(next+2+count*12, le);
    if (next===0) break;
  }
  console.log('  pages', pages);
}

function magickConvert(width) {
  const bytes = new Uint8Array(avif);
  const settings = new MagickReadSettings({ format: MagickFormat.Avif, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(` ping(len=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} colorSpace=${images[0].colorSpace} profiles=${JSON.stringify(images[0].profileNames)} hasAlpha=${images[0].hasAlpha} compression=${images[0].settings.compression})`);
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b)=>b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
      console.log(' icc branch taken');
    } else if (image.colorSpace !== ColorSpace.sRGB) { image.colorSpace = ColorSpace.sRGB; console.log(' set sRGB from', String(image.colorSpace)); }
    else console.log(' already sRGB, no icc');
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(` decoded ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} profiles=${JSON.stringify(image.profileNames)} settings.compression=${image.settings.compression}`);
  }
  const image = images[0];
  if (width !== undefined) {
    const scale = Math.min(width / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width*scale)), th = Math.max(1, Math.round(image.height*scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    console.log(` resize fit width=${width} -> ${tw}x${th} (Lanczos)`);
  }
  // prepareOutput tiff branch exactly:
  image.settings.compression = CompressionMethod.Zip;
  console.log(` prepareOutput tiff: compression=${image.settings.compression} (Zip) quality=${image.quality}`);
  let out; image.write(MagickFormat.Tiff, (b)=>{ out = Uint8Array.from(b); });
  images.dispose();
  return out;
}

const tiff = magickConvert(undefined);
await writeFile(fileURLToPath(new URL('./bands-magick.tiff', import.meta.url)), tiff);
console.log('MAGICK TIFF (blank) bytes', tiff.length, 'magic hex', [...tiff.subarray(0,4)].map(b=>b.toString(16).padStart(2,'0')).join(' '), 'II*?', tiff.subarray(0,2).toString('ascii'));
surveyTiff(tiff);
console.log(' magick TIFF sharp meta', JSON.stringify(await sharp(tiff).metadata()));
await samples('magick-TIFF', tiff, [...interior, ...edges]);
try { const s2 = await sharp(tiff).replaceAlpha().raw().toBuffer({resolveWithObject:true}); console.log(' replaceAlpha info', JSON.stringify(s2.info)); } catch(e){ console.log(' replaceAlpha err', e.message); }
// sharp tiff to png cross-check encoder difference
const sharpTiff = await sharp(avif).tiff().toBuffer();
console.log('sharp TIFF (default) bytes', sharpTiff.length, 'meta', JSON.stringify(await sharp(sharpTiff).metadata()));
surveyTiff(sharpTiff);
await samples('sharp-TIFF', sharpTiff, interior);

const fitted = magickConvert(32);
await writeFile(fileURLToPath(new URL('./bands-magick-w32.tiff', import.meta.url)), fitted);
console.log('MAGICK TIFF width=32 bytes', fitted.length);
surveyTiff(fitted);
console.log(' fitted meta', JSON.stringify(await sharp(fitted).metadata()));
await samples('fitted(w32)-TIFF', fitted, [[4,8],[12,8],[20,8],[28,8],[4,4],[20,12],[28,12]]);

// opaque-only check: does TIFF keep 3 samples when no alpha? (informational)
{
  const raw2 = Buffer.alloc(16*16*4, 255); // all opaque white-ish
  const avif2 = await sharp(raw2, { raw:{width:16,height:16,channels:4} }).avif({lossless:true}).toBuffer();
  const settings = new MagickReadSettings({ format: MagickFormat.Avif, frameCount: 1 });
  const images = MagickImageCollection.create(); images.ping(new Uint8Array(avif2), settings); images.read(new Uint8Array(avif2), settings);
  const image = images[0]; console.log('opaque16 ping hasAlpha', image.hasAlpha, 'meta', JSON.stringify(await sharp(avif2).metadata()));
  image.strip(); image.depth=8; image.settings.compression=CompressionMethod.Zip;
  let out; image.write(MagickFormat.Tiff, b=>{out=Uint8Array.from(b);});
  console.log('opaque16 TIFF bytes', out.length); surveyTiff(out);
  console.log('opaque16 sharp meta', JSON.stringify(await sharp(out).metadata()));
  await samples('opaque16-TIFF', out, [[8,8]]);
  images.dispose();
}

// dimension cap probe
const wideRaw = Buffer.alloc(4097*4*4, 255);
const wideAvif = await sharp(wideRaw, { raw: { width: 4097, height: 4, channels: 4 } }).avif({ lossless: true }).toBuffer();
console.log('wide 4097x4 AVIF bytes', wideAvif.length);
{
  const settings = new MagickReadSettings({ format: MagickFormat.Avif, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(new Uint8Array(wideAvif), settings);
  console.log(` magick ping wide: ${images[0].width}x${images[0].height} -> exceeds 4096: ${images[0].width > 4096}`);
  images.dispose();
}
console.log('done');
