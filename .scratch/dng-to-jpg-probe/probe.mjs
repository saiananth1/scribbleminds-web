import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, MagickColors, AlphaAction } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for dng->jpg (conversionDefinition('dng','jpg')):
// identify(): len>=12; PNG/JPG/BMP/TGA/RIFf/GIF/PSD branches abbreviated; TIFF branch lines 166-179:
//   LE 0x49492a00 (II*\0) or BE 0x4d4d002a; CR brand ascii(8,4)=='CR\x02\x00' => cr2 (checked first);
//   IFD0 tag 50706 (DNGVersion) => 'dng'; tag 262==2 => 'tiff'; else undefined. IFD past EOF => undefined.
// worker image-worker.ts:41-44: from=identify(bytes); expected='dng'; mismatch => variantError ?? 'invalid'.
// variantError lines 119-122: surveyTiff photometric!==2 or maxBits>8 => 'tiffVariant'.
// readImages lines 219-254: settings {format: codecs.dng=MagickFormat.Dng, frameCount:1};
//   if dng/cr2 setDefine(MagickFormat.Dng,'use-camera-wb',true) lines 229-231 (ONLY raw define);
//   ping; validateFrames (4096/side, 12.5MP, canvas); read; validateFrames; per image:
//   autoOrient(); icc? transform to sRGB : colorSpace!==sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert lines 317-322 (single image): resizeConversion FIRST (fit-inside Lanczos lines 295-310,
//   blank keeps size, width/height 1..4096 int else 'settings'), then encode->prepareOutput JPG lines 262-265:
//   backgroundColor=MagickColors.White; alpha(AlphaAction.Remove); quality = quality ?? 92
//   (quality field validated 1..100 int lines 286-292). NO subsampling/progressive/quality define set in code.
//   write(MagickFormat.Jpeg) with verifyOutput lines 312-314: identify(bytes)==='jpg' (FF D8 FF check).
// Equivalence limits: Node uses repo x86 magick.wasm (same version the browser worker bundles, different
// runtime). sharp only decodes/measures outputs; not in browser path. Byte counts are probe measurements
// on this flat fixture; browser equality is NOT proven here — spec uses ranges/tolerances around them.
// Fixture: tests/fixtures/image-tools/bayer.dng copied to tests/fixtures/examples/dng-to-jpg/bayer.dng.

const SRC = fileURLToPath(new URL('../../tests/fixtures/image-tools/bayer.dng', import.meta.url));
const EXAMPLE = fileURLToPath(new URL('../../tests/fixtures/examples/dng-to-jpg/bayer.dng', import.meta.url));
const sha = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16);
const dng = await readFile(SRC);
await mkdir(fileURLToPath(new URL('../../tests/fixtures/examples/dng-to-jpg', import.meta.url)), { recursive: true });
await copyFile(SRC, EXAMPLE);
const example = await readFile(EXAMPLE);
console.log(`fixture src=${SRC} bytes=${dng.length} sha16=${sha(dng)}`);
console.log(`fixture example copy bytes=${example.length} sha16=${sha(example)} identical=${dng.equals(example)}`);
console.log('header bytes 0..8:', [...dng.subarray(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join(' '), 'ascii:', JSON.stringify(dng.subarray(0, 4).toString('latin1')));

function identifyMirror(bytes) {
  if (bytes.length < 12) return undefined;
  const ascii = (o, s) => Buffer.from(bytes.subarray(o, o + s)).toString('ascii');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) {
    for (let off = 8; off + 12 <= bytes.length;) { const len = view.getUint32(off), type = ascii(off + 4, 4); if (type === 'acTL') throw new Error('sequence'); if (type === 'IDAT') return 'png'; off += 12 + len; }
    return undefined;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (ascii(0, 2) === 'BM' && bytes.length > 54) return 'bmp';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'webp';
  if (ascii(0, 6) === 'GIF89a' || ascii(0, 6) === 'GIF87a') return 'gif';
  const littleEndian = view.getUint32(0) === 0x49492a00;
  if (littleEndian || view.getUint32(0) === 0x4d4d002a) {
    if (ascii(8, 4) === 'CR\x02\x00') return 'cr2';
    const ifd = view.getUint32(4, littleEndian);
    if (ifd > bytes.length - 2) return undefined;
    const count = view.getUint16(ifd, littleEndian);
    if (ifd + 2 + count * 12 > bytes.length) return undefined;
    let tiffRgb = false;
    for (let idx = ifd + 2; idx < ifd + 2 + count * 12; idx += 12) { const tag = view.getUint16(idx, littleEndian); if (tag === 50706) return 'dng'; if (tag === 262) tiffRgb = view.getUint16(idx + 8, littleEndian) === 2; }
    return tiffRgb ? 'tiff' : undefined;
  }
  if (bytes.length >= 16 && ascii(4, 4) === 'ftyp') { const end = view.getUint32(0); const brands = [ascii(8, 4)]; for (let off = 16; off + 4 <= end; off += 4) brands.push(ascii(off, 4)); if (brands.includes('avif')) return 'avif'; if (brands.some((b) => ['heic','heix','heim','heis','hevm','hevs'].includes(b))) return 'heic'; }
  return undefined;
}
function surveyMirror(bytes) {
  if (bytes.length < 10) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const le = view.getUint32(0) === 0x49492a00; if (!le && view.getUint32(0) !== 0x4d4d002a) return undefined;
  const rs = (o) => view.getUint16(o, le), rl = (o) => view.getUint32(o, le);
  let next = rl(4), pages = 0, photometric, maxBits = 0;
  while (next >= 8 && next + 2 <= bytes.length && pages < 1000) {
    const count = rs(next), end = next + 2 + count * 12; if (end + 4 > bytes.length) return undefined; pages++;
    for (let e = next + 2; e < end; e += 12) { const tag = rs(e); if (tag !== 258 && tag !== 262) continue; const type = rs(e + 2), total = rl(e + 4); if (total < 1 || total > 8) continue; let vals = []; if (type === 3 && total <= 2) vals = [rs(e + 8), rs(e + 10)].slice(0, total); else if (type === 4 && total === 1) vals = [rl(e + 8)]; else if (type === 3) { const at = rl(e + 8); if (at + total * 2 > bytes.length) continue; for (let i = 0; i < total; i++) vals.push(rs(at + i * 2)); } else continue; if (tag === 262) photometric = vals[0]; else maxBits = Math.max(maxBits, ...vals); }
    next = rl(end); if (next === 0) break;
  }
  return pages > 0 ? { pages, photometric, maxBitsPerSample: maxBits } : undefined;
}
function variantMirror(bytes) { const t = surveyMirror(bytes); if (t && ((t.photometric !== undefined && t.photometric !== 2) || t.maxBitsPerSample > 8)) return 'tiffVariant'; return undefined; }
console.log('identifyMirror(bayer.dng)=', identifyMirror(dng), 'variantMirror(survey only, worker only calls it on mismatch)=', variantMirror(dng));
const textBytes = Buffer.from('not a dng file at all');
console.log("identifyMirror(text)=", identifyMirror(textBytes), 'variant=', variantMirror(textBytes), '-> worker: invalid');
function synthTiff({ photometric, bits, withDngVersion }) {
  const tags = [[256,4,1,96],[257,4,1,64],[258,3,1,bits],[262,3,1,photometric]]; if (withDngVersion) tags.push([50706,1,4,0x00000401]); tags.sort((a,b)=>a[0]-b[0]);
  const buf = Buffer.alloc(8 + 2 + tags.length*12 + 4); buf.write('II*\0',0,'latin1'); buf.writeUInt32LE(8,4); buf.writeUInt16LE(tags.length,8);
  tags.forEach(([tag,type,n,val],i)=>{ const e=10+i*12; buf.writeUInt16LE(tag,e); buf.writeUInt16LE(type,e+2); buf.writeUInt32LE(n,e+4); if(type===3) buf.writeUInt16LE(val,e+8); else buf.writeUInt32LE(val,e+8); });
  buf.writeUInt32LE(0,10+tags.length*12); return buf;
}
const cfaNoVer = synthTiff({ photometric: 32803, bits: 16, withDngVersion: false });
console.log(`synth TIFF CFA16 no50706: identify=${identifyMirror(cfaNoVer)} survey=${JSON.stringify(surveyMirror(cfaNoVer))} variant=${variantMirror(cfaNoVer)} -> worker: tiffVariant`);
const pngBytes = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 12, g: 34, b: 56 } } }).png().toBuffer();
console.log(`PNG bytes named .dng: identify=${identifyMirror(pngBytes)} variant=${variantMirror(pngBytes)} -> worker: invalid`);
// TIFF tags of fixture
{
  const view = new DataView(dng.buffer, dng.byteOffset, dng.byteLength); const ifd = view.getUint32(4, true); const count = view.getUint16(ifd, true);
  console.log(`IFD0 offset=${ifd} count=${count} nextIFD=${view.getUint32(ifd+2+count*12,true)}`);
  const wanted = new Set([256,257,258,259,262,273,274,277,278,279,284,330,33422,50706,50717,50728]);
  for (let i=0;i<count;i++){ const e=ifd+2+i*12; const tag=view.getUint16(e,true),type=view.getUint16(e+2,true),n=view.getUint32(e+4,true); if(!wanted.has(tag)) continue; let shown=''; if(type===1){const at=n<=4?e+8:n; shown=`bytes=[${[...dng.subarray(at,at+n)]}]`;} else if(type===3) shown=`shorts=[${n<=2?view.getUint16(e+8,true):''}]`; else if(type===4) shown=`longs=[${view.getUint32(e+8,true)}]`; else if(type===5) shown=`rationals-offset=${view.getUint32(e+8,true)}`; console.log(` tag ${tag} type ${type} count ${n} ${shown}`); }
}

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK');

function readMirror(bytes, label, { cameraWb = true } = {}) {
  const t0 = Date.now();
  const settings = new MagickReadSettings({ format: MagickFormat.Dng, frameCount: 1 });
  if (cameraWb) settings.setDefine(MagickFormat.Dng, 'use-camera-wb', true);
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  const p = images[0];
  console.log(`${label} ping(cameraWb=${cameraWb}): len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${String(p.colorSpace)} profiles=[${p.profileNames}] hasAlpha=${p.hasAlpha} format=${String(p.format)}`);
  if (p.width < 1 || p.height < 1 || p.width > 4096 || p.height > 4096 || p.width*p.height > 12_500_000) throw new Error('dimensions');
  images.read(bytes, settings);
  for (const image of images) {
    const before = `${image.width}x${image.height} cs=${String(image.colorSpace)} profiles=[${image.profileNames}]`;
    image.autoOrient(); console.log(`${label} autoOrient: ${before} -> ${image.width}x${image.height}`);
    if (image.profileNames.includes('icc')) { console.log(`${label} icc present (code transforms; probe skips bytes)`); }
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(`${label} colorSpace ${String(image.colorSpace)} -> set sRGB`); image.colorSpace = ColorSpace.sRGB; }
    else console.log(`${label} already sRGB, no transform`);
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(`${label} after strip/depth8: ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} elapsedMs=${Date.now()-t0}`);
  }
  return images;
}
function transport(image, fmt) { let out; image.write(fmt, (b) => { out = Uint8Array.from(b); }); return out; }
async function rawPixels(buf) { const d = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { info: d.info, at: (x,y) => { const o=(y*d.info.width+x)*d.info.channels; return [...d.data.subarray(o,o+4)]; } }; }
function jpegMarkers(input) {
  const buf = Buffer.from(input);
  const out = []; let i = 2;
  while (i + 4 <= buf.length) { if (buf[i] !== 0xff) { i++; continue; } const m = buf[i+1]; if (m === 0xd8 || m === 0xd9 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; } const len = buf.readUInt16BE(i+2); if (m === 0xc0 || m === 0xc1 || m === 0xc2) { const prec = buf[i+4], h = buf.readUInt16BE(i+5), w = buf.readUInt16BE(i+7), comps = buf[i+9]; const samp = []; for (let c=0;c<comps;c++) samp.push(`id${buf[i+10+c*3]}=0x${buf[i+11+c*3].toString(16).padStart(2,'0')}`); out.push(`SOF${m-0xc0} ${w}x${h} prec${prec} comps${comps} sampling=${samp.join(',')}`); } if (m === 0xda) break; i += 2 + len; }
  return out.join('; ') || '(none)';
}
function convertMirror(images, label, { width, height, quality } = {}) {
  const image = images[0];
  if (width !== undefined || height !== undefined) {
    const scale = Math.min(width === undefined ? Infinity : width/image.width, height === undefined ? Infinity : height/image.height);
    const tw = Math.max(1, Math.round(image.width*scale)), th = Math.max(1, Math.round(image.height*scale));
    if (tw !== image.width || th !== image.height) { image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage(); }
    console.log(`${label} resized to ${tw}x${th}`);
  }
  // JPG branch lines 262-265 exactly:
  image.backgroundColor = MagickColors.White;
  image.alpha(AlphaAction.Remove);
  image.quality = quality ?? 92;
  console.log(`${label} background=White alphaRemove quality=${image.quality} (no subsampling/progressive set)`);
  const out = transport(image, MagickFormat.Jpeg);
  console.log(`${label} verifyOutput: identifyMirror(out)=${identifyMirror(out)} firstBytes=${Buffer.from(out.subarray(0,3)).toString('hex')}`);
  return out;
}
async function describeJpg(bytes, label, ref) {
  console.log(`${label} JPG bytes=${bytes.length} markers=${jpegMarkers(bytes)} soi=${Buffer.from(bytes.subarray(0,2)).toString('hex')}`);
  const meta = await sharp(bytes).metadata();
  console.log(`${label} sharp meta: format=${meta.format} mediaType=${meta.mediaType} ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} channels=${meta.channels} space=${meta.space} samplingFactor=${meta.samplingFactor} progressive=${meta.progressive} hasProfile=${meta.hasProfile}`);
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x,y) => { const o=(y*d.info.width+x)*d.info.channels; return [...d.data.subarray(o,o+4)]; };
  if (ref && d.info.width === ref.info.width && d.info.height === ref.info.height) {
    let mx=0,sum=0,n=0,over4=0,over8=0,over16=0; const bucket={interior:{mx:0,over16:0,n:0},join:{mx:0,over16:0,n:0}};
    for (let y=0;y<d.info.height;y++) for (let x=0;x<d.info.width;x++) {
      const dist = Math.min(Math.abs(x-31),Math.abs(x-32),Math.abs(x-63),Math.abs(x-64));
      const b = dist<=3 ? bucket.join : bucket.interior;
      const a=px(x,y), r=ref.at(x,y);
      for (let c=0;c<3;c++){ const df=Math.abs(a[c]-r[c]); if(df>mx)mx=df; sum+=df; n++; if(df>4)over4++; if(df>8)over8++; if(df>16)over16++; if(df>b.mx)b.mx=df; if(df>16)b.over16++; b.n++; }
    }
    console.log(`${label} deviation vs decoded(PNG transport): whole maxAbsRGB=${mx} meanAbsRGB=${(sum/n).toFixed(3)} channels>4=${over4} >8=${over8} >16=${over16} of ${n}`);
    console.log(`${label} deviation interior(>=4 cols from joins x31/32/63/64): max=${bucket.interior.mx} >16=${bucket.interior.over16} of ${bucket.interior.n}`);
    console.log(`${label} deviation join-columns(within3): max=${bucket.join.mx} >16=${bucket.join.over16} of ${bucket.join.n}`);
    const cols=[30,31,32,33,62,63,64,65]; const colMax={}; for(const x of cols){ let m=0; for(let y=0;y<d.info.height;y++){ const a=px(x,y),r=ref.at(x,y); for(let c=0;c<3;c++) m=Math.max(m,Math.abs(a[c]-r[c])); } colMax[x]=m; }
    console.log(`${label} per-col max deviation x30,31,32,33,62,63,64,65 = ${cols.map(x=>colMax[x]).join(',')}`);
    // interior-only max excluding x29-34 and x61-66 (8 join columns as avif probe)
    let imx=0,isum=0,in2=0; for(let y=0;y<d.info.height;y++) for(let x=0;x<d.info.width;x++){ if((x>=30&&x<=33)||(x>=62&&x<=65)) continue; const a=px(x,y),r=ref.at(x,y); for(let c=0;c<3;c++){ const df=Math.abs(a[c]-r[c]); imx=Math.max(imx,df); isum+=df; in2++; } }
    console.log(`${label} deviation excluding 8 join cols (x30-33,x62-65): max=${imx} mean=${(isum/in2).toFixed(3)}`);
    let worst=null; for(let y=0;y<d.info.height;y++) for(let x=0;x<d.info.width;x++){ const a=px(x,y),r=ref.at(x,y); for(let c=0;c<3;c++){ const df=Math.abs(a[c]-r[c]); if(!worst||df>worst.df) worst={x,y,c,df,got:a,ref:r}; } }
    console.log(`${label} worst: ${JSON.stringify(worst)}`);
  }
  return { meta, px, raw: d };
}

let decWithWb = null;
{
  const images = readMirror(new Uint8Array(dng), 'DECODE-WB');
  const dec = await rawPixels(transport(images[0], MagickFormat.Png)); decWithWb = dec;
  console.log(`DECODE-WB png ${dec.info.width}x${dec.info.height}`);
  for (const [x,y] of [[16,32],[48,32],[80,32],[31,32],[32,32],[63,32],[64,32],[12,8],[84,56]]) console.log(` DECODE-WB pixel ${x},${y} = [${dec.at(x,y)}]`);
  let rowDiff=0; for(let y=0;y<64;y++) for(let x=0;x<96;x++){ const a=dec.at(x,y),b=dec.at(x,32); if(a.some((v,i)=>v!==b[i])) rowDiff++; } console.log(` DECODE-WB pixels differing from y=32 row: ${rowDiff}/6144`);
  const runs=[]; let start=0; const row=(x)=>dec.at(x,32).slice(0,3).join(','); for(let x=1;x<=96;x++) if(x===96||row(x)!==row(start)){ runs.push(`x${start}-${x-1}=[${row(start)}]`); start=x; } console.log(` DECODE-WB y=32 runs: ${runs.join(' ')}`);
  images.dispose();
}
{
  const images = readMirror(new Uint8Array(dng), 'DECODE-NOWB', { cameraWb: false });
  const dec = await rawPixels(transport(images[0], MagickFormat.Png));
  let mx=0,diffPx=0; for(let y=0;y<64;y++) for(let x=0;x<96;x++){ const a=dec.at(x,y),b=decWithWb.at(x,y); let any=false; for(let c=0;c<4;c++){ const df=Math.abs(a[c]-b[c]); if(df>mx)mx=df; if(df)any=true; } if(any)diffPx++; }
  console.log(`DECODE-NOWB vs WITH-WB: maxAbs=${mx} differingPixels=${diffPx}/6144 (AsShotNeutral in fixture is 1,1,1 per dng-to-avif probe)`);
  images.dispose();
}
{ const images = readMirror(new Uint8Array(dng), 'A-def'); const jpg = convertMirror(images, 'A-def92'); await writeFile(fileURLToPath(new URL('./bayer.jpg', import.meta.url)), jpg); const r = await describeJpg(jpg, 'A-def92', decWithWb); for (const [x,y] of [[16,32],[48,32],[80,32],[12,32],[31,32],[32,32],[63,32],[64,32]]) console.log(` A-def92 pixel ${x},${y} decoded=[${decWithWb.at(x,y)}] got=[${r.px(x,y)}]`); images.dispose(); }
{ const images = readMirror(new Uint8Array(dng), 'B-w48'); const jpg = convertMirror(images, 'B-w48-q92', { width: 48 }); await writeFile(fileURLToPath(new URL('./bayer-w48.jpg', import.meta.url)), jpg); const r = await describeJpg(jpg, 'B-w48-q92', null); for (const [x,y] of [[8,16],[24,16],[40,16],[6,16],[18,16],[42,16]]) console.log(` B-w48 pixel ${x},${y} got=[${r.px(x,y)}]`); images.dispose(); }
{ const images = readMirror(new Uint8Array(dng), 'Q75'); const jpg = convertMirror(images, 'Q75', { quality: 75 }); await writeFile(fileURLToPath(new URL('./bayer-q75.jpg', import.meta.url)), jpg); const r = await describeJpg(jpg, 'Q75', decWithWb); for (const [x,y] of [[16,32],[48,32],[80,32],[31,32],[32,32]]) console.log(` Q75 pixel ${x},${y} decoded=[${decWithWb.at(x,y)}] got=[${r.px(x,y)}]`); images.dispose(); }
console.log('done');
