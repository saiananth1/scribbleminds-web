import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, CompressionMethod } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Probe mirrors src/tools/image/image-codecs.ts for bmp->tiff:
// identify(): bmp iff 'BM' && length>54 (line 157). No depth gate there.
// readImages(from=bmp): format=Bmp, frameCount=1 (not animated), ping -> validateFrames
//   (checkDimensions 4096/side, 12.5MP) -> read -> validate; per image autoOrient();
//   icc? transformColorSpace(srgbProfile) : colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single: resizeConversion fit-inside Lanczos (blank=no-op; optionalDimension 1..4096 else 'settings');
// encode -> prepareOutput(tiff): image.settings.compression = CompressionMethod.Zip ONLY
//   (line 273: `if (to === 'tiff') image.settings.compression = CompressionMethod.Zip;`)
//   no quality, no alpha removal/background (jpg branch only removes alpha).
// verifyOutput: identify(bytes)==='tiff' else 'encode'.
// Equivalence limits: Node init with repo x86 magick.wasm (same build worker loads).
//   sharp decodes/measures TIFF outputs only (sharp cannot decode BMP here).
//   Browser Worker byte equality is NOT proven by this probe alone; live spec asserts
//   (Chromium strict bytes if probe justifies, else dims/pixels/tags). State that.

const fixture = (name) => fileURLToPath(new URL(`../../tests/fixtures/examples/bmp-to-tiff/${name}`, import.meta.url));
const sibling = (name) => fileURLToPath(new URL(`../../tests/fixtures/examples/bmp-to-png/${name}`, import.meta.url));
for (const n of ['bands.bmp','bands-alpha.bmp','padded.bmp']) {
  const a = await readFile(fixture(n)); const b = await readFile(sibling(n));
  console.log(n, a.length, 'identical-to-bmp-to-png?', Buffer.compare(a,b)===0, 'BM?', a.subarray(0,2).toString('ascii'), 'w', a.readInt32LE(18), 'h', a.readInt32LE(22), 'bpp', a.readUInt16LE(28), 'dib', a.readUInt32LE(14));
  try { console.log(' sharp meta', JSON.stringify(await sharp(a).metadata())); } catch(e){ console.log(' sharp cannot decode BMP:', e.message); }
}

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK bytes', wasm.length, 'CompressionMethod.Zip=', CompressionMethod.Zip);

function pxAt(buf, info, x, y){ const o=(y*info.width+x)*info.channels; return [...buf.subarray(o,o+info.channels)]; }
async function samples(label, buffer, points){
  const r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'raw info', JSON.stringify(r.info));
  for (const [x,y] of points) console.log(' ', label, `pixel ${x},${y}`, pxAt(r.data, r.info, x, y));
  return r;
}
function surveyTiff(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  console.log(' TIFF header hex', Buffer.from(bytes.subarray(0,8)).toString('hex'), 'le=', le, 'magic=', le?view.getUint16(2,true):view.getUint16(2,false));
  const tags = {};
  let next = view.getUint32(4, le); let pages=0;
  while (next>=8 && next+2<=bytes.length && pages<10) {
    const count = view.getUint16(next, le); pages++;
    console.log(`  IFD${pages} @${next} entries=${count}`);
    for (let e=next+2; e<next+2+count*12; e+=12) {
      const tag=view.getUint16(e,le), type=view.getUint16(e+2,le), total=view.getUint32(e+4,le);
      let val;
      if (type===3) val = total<=2 ? [view.getUint16(e+8,le),view.getUint16(e+10,le)].slice(0,total) : (()=>{const at=view.getUint32(e+8,le); const a=[]; for(let i=0;i<total;i++)a.push(view.getUint16(at+i*2,le)); return a;})();
      else if (type===4) val = total===1 ? [view.getUint32(e+8,le)] : (()=>{const at=view.getUint32(e+8,le); const a=[]; for(let i=0;i<total;i++)a.push(view.getUint32(at+i*4,le)); return a;})();
      else if (type===1||type===7) val=[view.getUint8(e+8)];
      else val=`type${type} total${total} raw@${view.getUint32(e+8,le)}`;
      const names={256:'ImageWidth',257:'ImageLength',258:'BitsPerSample',259:'Compression',262:'Photometric',273:'StripOffsets',277:'SamplesPerPixel',278:'RowsPerStrip',279:'StripByteCounts',284:'PlanarConfig',317:'Predictor',338:'ExtraSamples',339:'SampleFormat'};
      tags[tag]=val;
      console.log(`    tag ${tag} ${names[tag]||''} =`, val);
    }
    next = view.getUint32(next+2+count*12, le);
    if (next===0) break;
  }
  console.log('  pages', pages, 'tags', JSON.stringify(tags));
  return tags;
}
function checkDimensionsMirror(w,h){
  if (!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w>4096||h>4096||w*h>12_500_000) throw new Error('dimensions');
}
function magickConvert(bytes, {label, resizeWidth}={}) {
  const settings = new MagickReadSettings({ format: MagickFormat.Bmp, frameCount: 1 });
  const images = MagickImageCollection.create();
  try {
    images.ping(new Uint8Array(bytes), settings);
    const p = images[0];
    console.log(`${label}: ping len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${p.colorSpace} hasAlpha=${p.hasAlpha} profiles=${JSON.stringify(p.profileNames)} format=${p.format}`);
    checkDimensionsMirror(p.width, p.height);
    images.read(new Uint8Array(bytes), settings);
    checkDimensionsMirror(images[0].width, images[0].height);
    for (const image of images) {
      image.autoOrient();
      if (image.profileNames.includes('icc')) {
        const profile = Uint8Array.from(atob(srgbProfile), (b)=>b.charCodeAt(0));
        image.transformColorSpace(new ColorProfile(profile));
        console.log(`${label}: icc branch`);
      } else if (image.colorSpace !== ColorSpace.sRGB) { image.colorSpace = ColorSpace.sRGB; console.log(`${label}: set sRGB`); }
      image.resetPage(); image.strip(); image.depth = 8;
    }
    const image = images[0];
    console.log(`${label}: decoded ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha}`);
    if (resizeWidth !== undefined) {
      const scale = resizeWidth/image.width;
      const tw = Math.max(1, Math.round(image.width*scale)), th = Math.max(1, Math.round(image.height*scale));
      image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
      console.log(`${label}: resize width=${resizeWidth} -> ${tw}x${th} Lanczos`);
    }
    image.settings.compression = CompressionMethod.Zip; // prepareOutput tiff branch, line 273
    console.log(`${label}: prepareOutput compression=${image.settings.compression} quality=${image.quality} hasAlpha=${image.hasAlpha}`);
    let out; image.write(MagickFormat.Tiff, (b)=>{ out = Uint8Array.from(b); });
    return out;
  } finally { images.dispose(); }
}

// 24-bit bands blank + width32
const bands = await readFile(fixture('bands.bmp'));
const t1 = magickConvert(bands, {label:'bands24'});
await writeFile(fileURLToPath(new URL('./bands-magick.tiff', import.meta.url)), t1);
console.log('bands24 MAGICK TIFF bytes', t1.length, 'header', t1.subarray(0,4).toString('hex'));
surveyTiff(t1);
console.log(' sharp meta', JSON.stringify(await sharp(t1).metadata()));
await samples('bands24-TIFF', t1, [[8,8],[24,8],[40,8],[40,24],[56,8],[0,0],[63,31],[15,16],[48,16]]);

const t1f = magickConvert(bands, {label:'bands24-fit', resizeWidth:32});
await writeFile(fileURLToPath(new URL('./bands-magick-w32.tiff', import.meta.url)), t1f);
console.log('bands24 fit32 TIFF bytes', t1f.length);
surveyTiff(t1f);
console.log(' sharp meta', JSON.stringify(await sharp(t1f).metadata()));
await samples('bands24fit-TIFF', t1f, [[4,4],[12,4],[20,4],[28,4],[20,12],[0,0],[31,15]]);

// padded 5x3 24-bit
const padded = await readFile(fixture('padded.bmp'));
const t2 = magickConvert(padded, {label:'padded24'});
console.log('padded MAGICK TIFF bytes', t2.length);
surveyTiff(t2);
console.log(' sharp meta', JSON.stringify(await sharp(t2).metadata()));
await samples('padded-TIFF', t2, [[0,0],[4,0],[0,2],[4,2],[2,1]]);

// 32-bit alpha blank + fit?
const alpha = await readFile(fixture('bands-alpha.bmp'));
const t3 = magickConvert(alpha, {label:'bands-alpha32'});
await writeFile(fileURLToPath(new URL('./bands-alpha-magick.tiff', import.meta.url)), t3);
console.log('bands-alpha32 MAGICK TIFF bytes', t3.length);
surveyTiff(t3);
console.log(' sharp meta', JSON.stringify(await sharp(t3).metadata()));
await samples('bands-alpha-TIFF', t3, [[8,16],[24,16],[40,16],[56,16],[8,0],[63,31],[15,16],[48,16]]);

const t3f = magickConvert(alpha, {label:'bands-alpha32-fit', resizeWidth:32});
console.log('bands-alpha32 fit32 TIFF bytes', t3f.length);
surveyTiff(t3f);
await samples('bands-alpha-fit-TIFF', t3f, [[4,8],[12,8],[20,8],[28,8]]);

// wide 4097x4 probe: ping behaviour in Node mirror (ping alone, before checkDimensions)
function wideBmp() {
  const width=4097,height=4,stride=Math.floor((24*width+31)/32)*4;
  const buffer=Buffer.alloc(54+stride*height,255);
  buffer.write('BM',0,'ascii'); buffer.writeUInt32LE(buffer.length,2); buffer.writeUInt32LE(54,10);
  buffer.writeUInt32LE(40,14); buffer.writeInt32LE(width,18); buffer.writeInt32LE(height,22);
  buffer.writeUInt16LE(1,26); buffer.writeUInt16LE(24,28); buffer.writeUInt32LE(2835,38); buffer.writeUInt32LE(2835,42);
  return buffer;
}
const wide = wideBmp();
console.log('\nwide4097 bytes', wide.length, 'identifyMirror BM+>54?', wide.subarray(0,2).toString('ascii')==='BM' && wide.length>54);
try {
  const settings = new MagickReadSettings({ format: MagickFormat.Bmp, frameCount: 1 });
  const images = MagickImageCollection.create();
  try { images.ping(new Uint8Array(wide), settings); console.log(` wide PING ALONE succeeded: ${images[0].width}x${images[0].height} -> mirror checkDimensions would throw 'dimensions'`); }
  catch(e){ console.log(' wide PING ALONE threw:', e.message, 'related', e.relatedErrors?.map(r=>r.message)); }
  images.dispose();
} catch(e){ console.log(' wide ping outer', e.message); }
try { magickConvert(wide,{label:'wide4097-full-mirror'}); console.log(' wide full mirror: NO ERROR'); }
catch(e){ console.log(' wide full mirror error:', e.message, '(if ping threw, worker classify likely invalid; if checkDimensions, dimensions)'); }

// truncated + bad
console.log('\nbad bytes identify: "not a bmp, just text........" len', Buffer.from('not a bmp, just text........').length, 'BM?', Buffer.from('not a bmp, just text........').subarray(0,2).toString('ascii'));
const trunc = bands.subarray(0,100);
console.log('truncated bands first100 identify BM+>54?', trunc.length>54);
try { magickConvert(trunc,{label:'truncated100'}); console.log(' truncated NO ERROR'); } catch(e){ console.log(' truncated error:', e.message?.slice(0,200), e.relatedErrors?.map(r=>r.message?.slice(0,160))); }

console.log('\ndone');
