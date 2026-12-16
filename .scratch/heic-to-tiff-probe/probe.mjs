import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, CompressionMethod } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Probe mirrors src/tools/image/image-codecs.ts for heic->tiff:
// readImages: MagickReadSettings{format:Heic, frameCount:1} ping+read, validateFrames caps
//   (4096px, 12.5MP); per image autoOrient(); icc? transform to bundled sRGB profile :
//   colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single-image: resizeConversion (Lanczos fit-inside-box; blank=no-op);
// encode -> prepareOutput(tiff): image.settings.compression = CompressionMethod.Zip ONLY
//   (no quality, no alpha removal/background); image.write(MagickFormat.Tiff).
// Equivalence limits: Node init with repo x86 magick.wasm bytes (same build worker loads);
//   sharp only measures/decodes outputs (and tries HEIC) in Node. Browser Worker
//   vs Node mirror byte equality is asserted (or not) by the Playwright spec, not proven here.

const fixturePath = fileURLToPath(new URL('../../tests/fixtures/examples/heic-to-tiff/still.heic', import.meta.url));
const heic = await readFile(fixturePath);
const sibling = await readFile(fileURLToPath(new URL('../../tests/fixtures/image-tools/still.heic', import.meta.url)));
console.log('fixture bytes', heic.length, 'identical to tests/fixtures/image-tools/still.heic?', Buffer.compare(heic, sibling)===0);
console.log('ftyp size', heic.readUInt32BE(0), 'major brand(8..12)', heic.subarray(8,12).toString('ascii'));
try {
  console.log('HEIC sharp meta', JSON.stringify(await sharp(heic).metadata()));
} catch (e) { console.log('HEIC sharp meta ERROR', e.message); }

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
console.log('fixture brands', isoBrands(heic));
console.log('heic brands recognized?', isoBrands(heic).some(b=>['heic','heix','heim','heis','hevm','hevs'].includes(b)));
console.log('sequence brands present?', isoBrands(heic).some(b=>['avis','hevc','hevx','msf1'].includes(b)));
for (const brand of ['avis','hevc','hevx','msf1']) {
  const seq = Buffer.from(heic); seq.write(brand, 8, 'ascii');
  console.log(`${brand}-patched brands`, isoBrands(seq), 'sequence?', isoBrands(seq).some(b=>['avis','hevc','hevx','msf1'].includes(b)));
}

function px(buf, info, x, y){ const o=(y*info.width+x)*info.channels; return [...buf.subarray(o,o+info.channels)]; }
async function samples(label, buffer, points){
  let r;
  try {
    r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  } catch(e){ console.log(label, 'sharp raw ERROR', e.message); return null; }
  console.log(label, 'raw info', JSON.stringify(r.info));
  for (const [x,y] of points) console.log(' ', label, `pixel ${x},${y}`, px(r.data, r.info, x, y));
  return r;
}

function surveyTiff(bytes, label='') {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00;
  console.log(label, 'TIFF header', Buffer.from(bytes.subarray(0,8)).toString('hex'), 'le=', le, 'magic=', le?view.getUint16(2,true):view.getUint16(2,false), 'bytes', bytes.length);
  let next = view.getUint32(4, le); let pages=0;
  const found = {};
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
      console.log(`    tag ${tag} ${names[tag]||''} =`, val);
      found[tag]=val;
    }
    next = view.getUint32(next+2+count*12, le);
    if (next===0) break;
  }
  console.log('  pages', pages, 'tag338 present?', 338 in found);
  return found;
}

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK, bytes', wasm.length, 'CompressionMethod.Zip =', CompressionMethod.Zip);

function magickConvert(inputBytes, width, outputFormat) {
  const bytes = new Uint8Array(inputBytes);
  const settings = new MagickReadSettings({ format: MagickFormat.Heic, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(` ping(len=${images.length} ${images[0].width}x${images[0].height} depth=${images[0].depth} colorSpace=${images[0].colorSpace} profiles=${JSON.stringify(images[0].profileNames)} format=${images[0].format} hasAlpha=${images[0].hasAlpha})`);
  images.read(bytes, settings);
  for (const image of images) {
    console.log(` after-read ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} profiles=${JSON.stringify(image.profileNames)} colorSpace=${image.colorSpace}`);
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b)=>b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
      console.log(' icc branch taken');
    } else if (image.colorSpace !== ColorSpace.sRGB) { const before=String(image.colorSpace); image.colorSpace = ColorSpace.sRGB; console.log(' set sRGB from', before); }
    else console.log(' already sRGB, no icc');
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(` decoded ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} profiles=${JSON.stringify(image.profileNames)} colorSpace=${image.colorSpace}`);
  }
  const image = images[0];
  if (width !== undefined) {
    const scale = Math.min(width / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width*scale)), th = Math.max(1, Math.round(image.height*scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    console.log(` resize fit width=${width} -> ${tw}x${th} (Lanczos)`);
  }
  if (outputFormat === MagickFormat.Tiff) {
    image.settings.compression = CompressionMethod.Zip;
    console.log(` prepareOutput tiff: compression=${image.settings.compression} (Zip) quality=${image.quality}`);
  }
  let out; image.write(outputFormat, (b)=>{ out = Uint8Array.from(b); });
  images.dispose();
  return out;
}

// HEIC mirror -> PNG (independent pixel reference via same magick decode)
const pngMirror = magickConvert(heic, undefined, MagickFormat.Png);
console.log('MAGICK PNG mirror bytes', pngMirror.length, 'meta', JSON.stringify(await sharp(pngMirror).metadata()));
await samples('HEIC-mirror-PNG', pngMirror, [[8,12],[40,12],[0,0],[47,23],[24,12],[8,0],[40,23]]);

// HEIC -> TIFF blank
const tiff = magickConvert(heic, undefined, MagickFormat.Tiff);
await writeFile(fileURLToPath(new URL('./still-magick.tiff', import.meta.url)), tiff);
console.log('MAGICK TIFF (blank) bytes', tiff.length);
const tags = surveyTiff(tiff, 'blank');
console.log(' blank sharp meta', JSON.stringify(await sharp(tiff).metadata()));
const tiffSamples = await samples('magick-TIFF', tiff, [[8,12],[40,12],[0,0],[47,23],[24,12],[8,0],[40,23]]);
const pngSamples = await samples('magick-PNG-for-compare', pngMirror, [[8,12],[40,12],[0,0],[47,23],[24,12],[8,0],[40,23]]);
console.log('pixel-exact TIFF vs HEIC-mirror-PNG (all sampled)? compare whole raw:');
try {
  const a = await sharp(tiff).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const b = await sharp(pngMirror).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  console.log(' tiff raw', a.info, 'png raw', b.info, 'buffers equal?', Buffer.compare(a.data,b.data)===0);
} catch(e){ console.log(' whole compare err', e.message); }

// Width 24 -> 24x12
const fitted = magickConvert(heic, 24, MagickFormat.Tiff);
await writeFile(fileURLToPath(new URL('./still-magick-w24.tiff', import.meta.url)), fitted);
console.log('MAGICK TIFF width=24 bytes', fitted.length);
surveyTiff(fitted, 'w24');
console.log(' fitted sharp meta', JSON.stringify(await sharp(fitted).metadata()));
await samples('fitted(w24)-TIFF', fitted, [[4,6],[20,6],[0,0],[23,11],[12,6]]);
// fitted mirror png for pixel comparison at same size
const fittedPng = magickConvert(heic, 24, MagickFormat.Png);
console.log(' fitted PNG mirror bytes', fittedPng.length);
await samples('fitted(w24)-PNGmirror', fittedPng, [[4,6],[20,6],[0,0],[23,11],[12,6]]);
try {
  const a = await sharp(fitted).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const b = await sharp(fittedPng).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  console.log(' fitted whole raw equal?', Buffer.compare(a.data,b.data)===0, a.info, b.info);
} catch(e){ console.log(' fitted compare err', e.message); }

// Phone-size fixture: metadata only via ping (avoid huge TIFF in probe log, but do blank TIFF byte count?)
// Do it: it mirrors a real iPhone photo with EXIF+ICC. Report tags/dims/bytes but not samples everywhere.
try {
  const phone = await readFile(fileURLToPath(new URL('../../tests/fixtures/image-tools/phone-size.heic', import.meta.url)));
  console.log('phone fixture bytes', phone.length, 'brands', isoBrands(phone));
  try { console.log(' phone sharp meta', JSON.stringify(await sharp(phone).metadata())); } catch(e){ console.log(' phone sharp meta ERROR', e.message); }
  const phoneTiff = magickConvert(phone, undefined, MagickFormat.Tiff);
  console.log('phone TIFF bytes', phoneTiff.length);
  surveyTiff(phoneTiff, 'phone');
  console.log(' phone TIFF sharp meta', JSON.stringify(await sharp(phoneTiff).metadata()));
} catch(e){ console.log('phone probe ERROR', e.stack||e.message); }

console.log('done');
