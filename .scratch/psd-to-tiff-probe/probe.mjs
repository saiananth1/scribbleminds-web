import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, CompressionMethod, ResourceLimits } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Probe mirrors src/tools/image/image-codecs.ts for psd->tiff:
// identify(): psd iff len>=26 && '8BPS' && version==1 (offset4 BE) && depth==8 (offset22 BE) && colorMode==3 (offset24 BE)
// readImages(from=psd): format=Psd, frameCount=1 (not animated), ping -> validateFrames
//   (checkDimensions 4096/side, 12.5MP; canvas check) -> read -> validate; per image autoOrient();
//   icc? transformColorSpace(srgbProfile) : colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single: resizeConversion fit-inside Lanczos (blank=no-op; optionalDimension 1..4096 else 'settings');
// encode -> prepareOutput(tiff): image.settings.compression = CompressionMethod.Zip ONLY
//   no quality, no alpha removal/background (jpg branch only).
// verifyOutput: identify(bytes)==='tiff' else 'encode'.
// Worker (image-worker.ts): ResourceLimits width/height=4096, area=12.5MP; identify fail ->
//   variantError(bytes,'psd',name) ?? 'invalid' => psdVariant when 8BPS/expected/.psd; readImages
//   generic failure with from=psd and classify invalid -> psdVariant; limit-like -> dimensions.
// Equivalence limit: Node x86 magick.wasm same build worker loads; probe does not by itself prove
//   in-browser worker byte-identical output. Live spec must assert tags/dims/pixels (+chromium bytes if justified).

const fixture = (name) => fileURLToPath(new URL(`../../tests/fixtures/examples/psd-to-tiff/${name}`, import.meta.url));
const orig = (name) => fileURLToPath(new URL(`../../tests/fixtures/image-tools/${name}`, import.meta.url));

const psd = await readFile(fixture('layers.psd'));
const psdOrig = await readFile(orig('layers.psd'));
console.log('fixture identical to image-tools/layers.psd?', Buffer.compare(psd, psdOrig) === 0, 'bytes', psd.length);
{
  const v = new DataView(psd.buffer, psd.byteOffset, psd.byteLength);
  console.log(' header magic=', psd.subarray(0,4).toString('ascii'), 'version=', v.getUint16(4), 'channels=', v.getUint16(12), 'h=', v.getUint32(14), 'w=', v.getUint32(18), 'depth=', v.getUint16(22), 'colorMode=', v.getUint16(24));
  try { console.log(' sharp meta PSD:', JSON.stringify(await sharp(psd).metadata())); } catch(e){ console.log(' sharp cannot decode PSD:', e.message); }
}

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
try { ResourceLimits.width = 4096n; ResourceLimits.height = 4096n; ResourceLimits.listLength = 49n; ResourceLimits.area = 12500000n; ResourceLimits.disk = 0n; } catch(e){ console.log('limits fail', e.message); }
console.log('magick wasm x86 init OK bytes', wasm.length, 'CompressionMethod.Zip=', CompressionMethod.Zip);

function identifyMirror(bytes){
  if (bytes.length < 26) return undefined;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o,s)=>String.fromCharCode(...bytes.subarray(o,o+s));
  if (ascii(0,4)==='8BPS' && v.getUint16(4)===1 && v.getUint16(22)===8 && v.getUint16(24)===3) return 'psd';
  return undefined;
}
function variantMirror(bytes, expected, filename){
  if (bytes.length>=4 && String.fromCharCode(...bytes.subarray(0,4))==='8BPS') return 'psdVariant';
  if (expected==='psd' || (filename && /\.psd$/i.test(filename))) return 'psdVariant';
  return undefined;
}
function pxAt(buf, info, x, y){ const o=(y*info.width+x)*info.channels; return [...buf.subarray(o,o+info.channels)]; }
async function samples(label, buffer, points){
  const r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'raw info', JSON.stringify(r.info));
  for (const [x,y] of points) console.log(' ', label, `pixel ${x},${y}`, pxAt(r.data, r.info, x, y));
  // distinct colors
  const colors = new Set();
  for (let k=0;k<r.data.length;k+=r.info.channels) colors.add([...r.data.subarray(k,k+r.info.channels)].join(','));
  console.log(' ', label, 'distinct RGBA=', colors.size, [...colors].slice(0,10).join(' | '));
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
      else if (type===1||type===7) { val = total===1 ? [view.getUint8(e+8)] : (()=>{const at=view.getUint32(e+8,le); const a=[]; for(let i=0;i<total;i++)a.push(view.getUint8(at+i)); return a;})(); }
      else val=`type${type} total${total} raw@${view.getUint32(e+8,le)}`;
      const names={256:'ImageWidth',257:'ImageLength',258:'BitsPerSample',259:'Compression',262:'Photometric',273:'StripOffsets',277:'SamplesPerPixel',278:'RowsPerStrip',279:'StripByteCounts',284:'PlanarConfig',317:'Predictor',338:'ExtraSamples',339:'SampleFormat'};
      tags[tag]=val;
      console.log(`    tag ${tag} ${names[tag]||''} (type${type} count${total}) =`, val);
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
  console.log(` identifyMirror=${identifyMirror(bytes)} variant=${variantMirror(bytes,'psd',label+'.psd')}`);
  const settings = new MagickReadSettings({ format: MagickFormat.Psd, frameCount: 1 });
  const images = MagickImageCollection.create();
  try {
    images.ping(new Uint8Array(bytes), settings);
    const p = images[0];
    console.log(`${label}: ping len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${p.colorSpace} hasAlpha=${p.hasAlpha} profiles=${JSON.stringify(p.profileNames)} format=${p.format} label=${p.label}`);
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
      else console.log(`${label}: already sRGB`);
      image.resetPage(); image.depth = 8;
      console.log(`${label}: pre-strip profiles=${JSON.stringify(image.profileNames)}`);
      image.strip();
    }
    const image = images[0];
    console.log(`${label}: decoded ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} colorSpace=${image.colorSpace} profiles=${JSON.stringify(image.profileNames)}`);
    if (resizeWidth !== undefined) {
      const scale = resizeWidth/image.width;
      const tw = Math.max(1, Math.round(image.width*scale)), th = Math.max(1, Math.round(image.height*scale));
      image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
      console.log(`${label}: resize width=${resizeWidth} -> ${tw}x${th} Lanczos`);
    }
    image.settings.compression = CompressionMethod.Zip;
    console.log(`${label}: prepareOutput compression=${image.settings.compression} quality=${image.quality} hasAlpha=${image.hasAlpha}`);
    let out; image.write(MagickFormat.Tiff, (b)=>{ out = Uint8Array.from(b); });
    return out;
  } finally { images.dispose(); }
}

// --- composite vs layer probe: unbounded vs frameCount 1 ---
console.log('\n== composite vs layer ==');
{
  const s = new MagickReadSettings({ format: MagickFormat.Psd });
  const images = MagickImageCollection.create();
  images.read(new Uint8Array(psd), s);
  console.log('unbounded count', images.length);
  for (let i=0;i<images.length;i++){
    let out; images[i].write(MagickFormat.Png,(b)=>{out=Uint8Array.from(b);});
    console.log(` frame${i} label=${images[i].label} ${images[i].width}x${images[i].height} pngBytes=${out.length}`);
    await samples(`unbounded-frame${i}`, out, [[8,12],[24,12],[40,12],[0,0],[47,23]]);
  }
  images.dispose();
}
{
  const s = new MagickReadSettings({ format: MagickFormat.Psd, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.read(new Uint8Array(psd), s);
  console.log('tool-path frameCount1 count', images.length, 'label=', images[0].label);
  let out; images[0].write(MagickFormat.Png,(b)=>{out=Uint8Array.from(b);});
  await samples('toolpath-frame0', out, [[8,12],[24,12],[40,12],[0,0],[47,23],[23,12]]);
  images.dispose();
}

// --- main blank ---
console.log('\n== layers.psd blank size -> TIFF ==');
const t1 = magickConvert(psd, {label:'layers-blank'});
await writeFile(fileURLToPath(new URL('./layers-magick.tiff', import.meta.url)), t1);
console.log('blank MAGICK TIFF bytes', t1.length, 'header', t1.subarray(0,4).toString('ascii'));
surveyTiff(t1);
console.log(' sharp meta', JSON.stringify(await sharp(t1).metadata()));
await samples('blank-TIFF', t1, [[8,12],[24,12],[40,12],[0,0],[47,23],[23,12],[23,0],[0,23]]);

// --- width 24 fit ---
console.log('\n== layers.psd Width 24 -> TIFF ==');
const t2 = magickConvert(psd, {label:'layers-w24', resizeWidth:24});
await writeFile(fileURLToPath(new URL('./layers-magick-w24.tiff', import.meta.url)), t2);
console.log('w24 MAGICK TIFF bytes', t2.length);
surveyTiff(t2);
console.log(' sharp meta', JSON.stringify(await sharp(t2).metadata()));
await samples('w24-TIFF', t2, [[4,6],[12,6],[23,6],[0,0],[11,6],[12,0]]);

// --- header variants (identify gate) ---
console.log('\n== header variants ==');
function patched(mutate){ const c=Buffer.from(psd); mutate(new DataView(c.buffer,c.byteOffset,c.byteLength)); return c; }
for (const [name, bytes] of [
  ['depth16', patched(v=>v.setUint16(22,16))],
  ['cmyk-mode4', patched(v=>v.setUint16(24,4))],
  ['gray-mode1', patched(v=>v.setUint16(24,1))],
  ['psb-version2', patched(v=>v.setUint16(4,2))],
  ['badtext', Buffer.from('not a psd at all')],
  ['truncated200', psd.subarray(0,200)],
  ['width4097-header', patched(v=>v.setUint32(18,4097))],
]) {
  console.log(name, 'len=', bytes.length, 'identify=', identifyMirror(bytes), 'variant=', variantMirror(bytes,'psd',name+'.psd'));
  try { const out = magickConvert(bytes,{label:name}); console.log(' ', name, 'CONVERTED bytes', out.length); }
  catch(e){ console.log(' ', name, 'mirror error:', e.message?.slice(0,250), 'related=', e.relatedErrors?.map(r=>r.message?.slice(0,180))); }
}
console.log('\ndone');
