import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, MagickColors, AlphaAction } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';
// NOTE: importing image-codecs.ts in Node fails (extensionless './srgb-profile'
// import inside it). identify() below is a line-for-line mirror of the relevant
// branches of src/tools/image/image-codecs.ts identify() (lines 142-181),
// labelled as a mirror — decode steps below use the real Magick WASM.
function identify(bytes) {
  if (bytes.length < 12) return undefined;
  const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) return 'png-check-omitted';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (ascii(0, 2) === 'BM' && bytes.length > 54) return 'bmp';
  const littleEndian = view.getUint32(0) === 0x49492a00;
  if (littleEndian || view.getUint32(0) === 0x4d4d002a) {
    if (ascii(8, 4) === 'CR\x02\x00') return 'cr2';
    return 'tiff-check-omitted';
  }
  return undefined;
}

// Real fixture copied from tests/fixtures/image-tools/canon-eos-20d.cr2 (used by
// tests/image-tools.spec.ts CR2->jpg/png full-size test). Never fabricated here.
const fixturePath = fileURLToPath(new URL('../../tests/fixtures/examples/cr2-to-jpg/canon-eos-20d.cr2', import.meta.url));
const bytes = await readFile(fixturePath);
console.log(`fixture bytes=${bytes.length} mib=${(bytes.length/1048576).toFixed(4)} mb_decimal=${(bytes.length/1000000).toFixed(4)}`);
console.log(`header hex=${bytes.subarray(0,16).toString('hex')} ascii8=${JSON.stringify(bytes.subarray(8,10).toString('ascii'))} versionBytes=${[...bytes.subarray(10,12)].join(',')} rawIfdOffsetLE=${bytes.readUInt32LE(12)} identify(real)=${identify(new Uint8Array(bytes))}`);

// identify() behaviour only (no decode claim) on synthetic / bad inputs
const synth = Buffer.alloc(16); synth.write('II*\x00',0,'binary'); synth.writeUInt32LE(16,4); synth.write('CR\x02\x00',8,'binary');
const synthBe = Buffer.alloc(16); synthBe.writeUInt32BE(0x4d4d002a,0); synthBe.write('CR\x02\x00',8,'binary');
console.log(`identify(synthetic LE TIFF+CR02 header,16B)=${identify(new Uint8Array(synth))}`);
console.log(`identify(synthetic BE TIFF+CR02 header,16B)=${identify(new Uint8Array(synthBe))}`);
console.log(`identify(text 'not a cr2')=${identify(new Uint8Array(Buffer.from('not a cr2')))}`);
console.log(`identify(truncated real header 8B)=${identify(new Uint8Array(bytes.subarray(0,8)))}`);
try { const m = await sharp(bytes).metadata(); console.log(`sharp(CR2) metadata unexpected success`, JSON.stringify({format:m.format,width:m.width,height:m.height})); }
catch(e){ console.log(`sharp(CR2) metadata throws: ${e.message}`); }

// --- Minimal TIFF IFD walk (little-endian fixture) to observe Make/Model + embedded preview existence ---
function parseIfds(buf){
  const le = buf[0]===0x49 && buf[1]===0x49; // 'II' in file order = little-endian TIFF
  const u16=(o)=> le?buf.readUInt16LE(o):buf.readUInt16BE(o);
  const u32=(o)=> le?buf.readUInt32LE(o):buf.readUInt32BE(o);
  const typeSizes={1:1,2:1,3:2,4:4,5:8,6:1,7:1,8:2,9:4,10:8,11:4,12:8};
  const val=(entry)=>{
    const type=u16(entry+2), count=u32(entry+4), total=(typeSizes[type]||1)*count;
    const off = total<=4 ? entry+8 : u32(entry+8);
    if(type===2) return buf.subarray(off,off+count).toString('ascii').replace(/\0.*$/s,'');
    if(type===3){ const a=[]; for(let i=0;i<count;i++) a.push(u16(off+i*2)); return a; }
    if(type===4){ const a=[]; for(let i=0;i<count;i++) a.push(u32(off+i*4)); return a; }
    return {type,count,off};
  };
  let next=u32(4); const ifds=[];
  while(next && ifds.length<6){
    const count=u16(next); const tags=[];
    for(let i=0;i<count;i++){ const e=next+2+i*12; tags.push({tag:u16(e), value:val(e)}); }
    ifds.push({offset:next,count,tags,next:u32(next+2+count*12)});
    next=ifds[ifds.length-1].next;
  }
  return ifds;
}
const ifds = parseIfds(bytes);
ifds.forEach((ifd,idx)=>{
  const pick=(t)=> ifd.tags.find(x=>x.tag===t)?.value;
  console.log(`IFD${idx} offset=${ifd.offset} entries=${ifd.count} W=${JSON.stringify(pick(256))} H=${JSON.stringify(pick(257))} compression=${JSON.stringify(pick(259))} photometric=${JSON.stringify(pick(262))} stripOffsets=${JSON.stringify(pick(273))} rowsPerStrip=${JSON.stringify(pick(278))} stripByteCounts=${JSON.stringify(pick(279))} jpegInterchange=${JSON.stringify(pick(513))}/${JSON.stringify(pick(514))} make=${JSON.stringify(pick(271))} model=${JSON.stringify(pick(272))} orientation=${JSON.stringify(pick(274))} datetime=${JSON.stringify(pick(306))}`);
  if(idx===0){
    const exifPtr = ifd.tags.find(x=>x.tag===34665)?.value;
    console.log(`  IFD0 ExifIFD pointer=${JSON.stringify(exifPtr)}`);
  }
});
// Extract IFD0 strip[s] as candidate embedded preview JPEG (probe-only comparison, NOT tool behaviour)
let previewBuf=null; let previewInfo='';
{
  const ifd0=ifds[0]; const pick=(t)=> ifd0.tags.find(x=>x.tag===t)?.value;
  const offs=pick(273), counts=pick(279);
  const offArr = Array.isArray(offs)?offs:[offs];
  const cntArr = Array.isArray(counts)?counts:[counts];
  if(offArr && cntArr){
    previewBuf = Buffer.concat(offArr.map((o,i)=> bytes.subarray(o,o+cntArr[i])));
    previewInfo=`IFD0 strips ${offArr.length} totalBytes=${previewBuf.length} head=${previewBuf.subarray(0,4).toString('hex')}`;
    console.log(`preview candidate: ${previewInfo}`);
    await writeFile(fileURLToPath(new URL('./embedded-preview-ifd0.jpg', import.meta.url)), previewBuf);
  }
}

// --- Magick mirror (src/tools/image/image-codecs.ts readImages + JPG prepareOutput) ---
const wasmPath = fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url));
let t0=Date.now();
await initializeImageMagick(new Uint8Array(await readFile(wasmPath)));
console.log(`magick x86 init OK ms=${Date.now()-t0}`);

async function px(buffer,x,y){
  const {data,info}=await sharp(buffer).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const o=(y*info.width+x)*info.channels; return [...data.subarray(o,o+4)];
}
async function samples(label,buffer,points){
  const meta=await sharp(buffer).metadata();
  console.log(`${label} meta ${JSON.stringify({format:meta.format,width:meta.width,height:meta.height,channels:meta.channels,hasAlpha:meta.hasAlpha,hasProfile:meta.hasProfile,space:meta.space,samplingFactor:meta.samplingFactor,progressive:meta.progressive})}`);
  for(const [x,y] of points) console.log(`  ${label} (${x},${y})`, await px(buffer,x,y));
}
function jpegMarkers(buf){
  const out=[]; let i=2;
  while(i+4<=buf.length){ if(buf[i]!==0xff){i++;continue;} const m=buf[i+1];
    if(m===0xd8||m===0xd9||(m>=0xd0&&m<=0xd7)){i+=2;continue;}
    const len=buf.readUInt16BE(i+2);
    if(m===0xc0||m===0xc1||m===0xc2){ const prec=buf[i+4],h=buf.readUInt16BE(i+5),w=buf.readUInt16BE(i+7),comps=buf[i+9]; const samp=[]; for(let c=0;c<comps;c++) samp.push(`id${buf[i+10+c*3]}=0x${buf[i+11+c*3].toString(16).padStart(2,'0')}`); out.push(`SOF${m-0xc0} ${w}x${h} prec${prec} comps${comps} sampling=${samp.join(',')}`); }
    if(m===0xda) break; i+=2+len; }
  return out.join('; ')||'(none)';
}
function writeFmt(image,fmt){ let out; image.write(fmt,(b)=>{out=Uint8Array.from(b);}); return Buffer.from(out); }

const settings = new MagickReadSettings({ format: MagickFormat.Cr2, frameCount: 1 });
settings.setDefine(MagickFormat.Dng, 'use-camera-wb', true); // exactly image-codecs.ts:229-231 (Dng key even for cr2)
const images = MagickImageCollection.create();
t0=Date.now(); images.ping(new Uint8Array(bytes), settings); console.log(`ping ms=${Date.now()-t0} len=${images.length}`);
{
  const im=images[0];
  console.log(`PING ${im.width}x${im.height} area=${im.width*im.height} depth=${im.depth} colorSpace=${im.colorSpace} hasAlpha=${im.hasAlpha} profiles=${JSON.stringify(im.profileNames)} orientation=${im.orientation}`);
  console.log(`PING attributes: ${JSON.stringify(im.attributeNames.slice(0,80))}`);
  for(const n of im.attributeNames){ if(/make|model|orient|exif|date|resolution|software/i.test(n)) console.log(`  attr ${n}=${im.getAttribute(n)}`); }
}
t0=Date.now(); images.read(new Uint8Array(bytes), settings); console.log(`read ms=${Date.now()-t0} len=${images.length}`);
for(const image of images){
  console.log(`READ raw ${image.width}x${image.height} depth=${image.depth} colorSpace=${image.colorSpace} hasAlpha=${image.hasAlpha} profiles=${JSON.stringify(image.profileNames)} orientation=${image.orientation}`);
  image.autoOrient();
  console.log(` after autoOrient ${image.width}x${image.height} orientation=${image.orientation} profiles=${JSON.stringify(image.profileNames)}`);
  if(image.profileNames.includes('icc')){
    const profile=Uint8Array.from(atob(srgbProfile),(b)=>b.charCodeAt(0));
    image.transformColorSpace(new ColorProfile(profile)); console.log(' ICC->sRGB transform applied');
  } else if(image.colorSpace!==ColorSpace.sRGB){ image.colorSpace=ColorSpace.sRGB; console.log(' colorSpace set sRGB'); }
  image.resetPage(); image.strip(); image.depth=8;
  console.log(` normalized ${image.width}x${image.height} depth=${image.depth} colorSpace=${image.colorSpace} profiles=${JSON.stringify(image.profileNames)} hasAlpha=${image.hasAlpha} attributes=${JSON.stringify(image.attributeNames.slice(0,40))}`);
}
const W=images[0].width, H=images[0].height;
const centre=[Math.floor(W/2),Math.floor(H/2)];
const points=[centre,[Math.floor(W/4),Math.floor(H/4)],[Math.floor(3*W/4),Math.floor(H/4)],[Math.floor(W/4),Math.floor(3*H/4)],[Math.floor(3*W/4),Math.floor(3*H/4)],[100,100],[W-101,100],[100,H-101],[W-101,H-101]];
console.log(`sample points centre=${centre} points=${JSON.stringify(points)}`);

// Decoded PNG intermediate (reference pixels before any JPG prepare step)
const png = writeFmt(images[0], MagickFormat.Png);
await writeFile(fileURLToPath(new URL('./decoded.png', import.meta.url)), png);
console.log(`decoded PNG bytes=${png.length}`);
await samples('decodedPNG', png, points);
const decodedPixels={};
for(const [x,y] of points) decodedPixels[`${x},${y}`]=await px(png,x,y);

// Embedded preview comparison (probe-only; tool code sets no preview define)
if(previewBuf){
  try{
    await samples('previewIFD0', previewBuf, points.map(([x,y])=>[Math.min(x,W-1),Math.min(y,H-1)]));
    console.log('preview-vs-decoded absolute diffs at same coords:');
    for(const [x,y] of points){
      const p=await px(previewBuf,Math.min(x,W-1),Math.min(y,H-1)); const d=decodedPixels[`${x},${y}`];
      console.log(`  (${x},${y}) preview=${p} decoded=${d} diff=${p.slice(0,3).map((v,i)=>Math.abs(v-d[i]))}`);
    }
  }catch(e){ console.log(`preview decode/samples failed: ${e.message}`); }
}

// JPG default quality 92 (prepareOutput jpg branch) on same decoded image
{ const im=images[0]; im.backgroundColor=MagickColors.White; im.alpha(AlphaAction.Remove); im.quality=92; }
const jpg92 = writeFmt(images[0], MagickFormat.Jpeg);
await writeFile(fileURLToPath(new URL('./out-jpg92.jpg', import.meta.url)), jpg92);
console.log(`JPG92 bytes=${jpg92.length} markers=${jpegMarkers(jpg92)}`);
await samples('JPG92', jpg92, points);
console.log('JPG92-vs-decodedPNG diffs:');
let maxDiff=0;
for(const [x,y] of points){ const j=await px(jpg92,x,y); const d=decodedPixels[`${x},${y}`]; const diff=j.slice(0,3).map((v,i)=>Math.abs(v-d[i])); maxDiff=Math.max(maxDiff,...diff); console.log(`  (${x},${y}) jpg=${j} decoded=${d} diff=${diff}`); }
console.log(`JPG92 maxDiffOverSamples=${maxDiff}`);

// JPG quality 75 explicit (pixels unchanged by prepareOutput except quality number)
images[0].quality=75;
const jpg75 = writeFmt(images[0], MagickFormat.Jpeg);
await writeFile(fileURLToPath(new URL('./out-jpg75.jpg', import.meta.url)), jpg75);
console.log(`JPG75 bytes=${jpg75.length} markers=${jpegMarkers(jpg75)}`);
await samples('JPG75', jpg75, points);
console.log('JPG75-vs-decodedPIN diffs:');
maxDiff=0;
for(const [x,y] of points){ const j=await px(jpg75,x,y); const d=decodedPixels[`${x},${y}`]; const diff=j.slice(0,3).map((v,i)=>Math.abs(v-d[i])); maxDiff=Math.max(maxDiff,...diff); console.log(`  (${x},${y}) jpg=${j} decoded=${d} diff=${diff}`); }
console.log(`JPG75 maxDiffOverSamples=${maxDiff}`);

// Half width resize (1761) with quality 92 — mirrors resizeConversion fit logic
images[0].quality=92;
{
  const scale=Math.min(1761/images[0].width, Infinity);
  const tw=Math.max(1,Math.round(images[0].width*scale)), th=Math.max(1,Math.round(images[0].height*scale));
  console.log(`resize target ${tw}x${th} scale=${scale}`);
  images[0].resize(new MagickGeometry(tw,th), FilterType.Lanczos); images[0].resetPage();
}
const jpgW = writeFmt(images[0], MagickFormat.Jpeg);
await writeFile(fileURLToPath(new URL('./out-jpg92-w1761.jpg', import.meta.url)), jpgW);
console.log(`JPG92-w1761 bytes=${jpgW.length} markers=${jpegMarkers(jpgW)}`);
const wpoints=[[880,587],[440,293],[1321,293],[440,880],[1321,880],[50,50]];
await samples('JPG92-w1761', jpgW, wpoints);
// reference: scaled coordinates in decoded PNG (approx tw*x/W) — report nearest decoded pixel diffs (resize resamples, so wider tolerance context only)
for(const [x,y] of wpoints){
  const sx=Math.min(W-1,Math.round(x*2)), sy=Math.min(H-1,Math.round(y*2));
  const j=await px(jpgW,x,y); const d=await px(png,sx,sy);
  console.log(`  resized (${x},${y}) jpg=${j} decoded@(${sx},${sy})=${d} diff=${j.slice(0,3).map((v,i)=>Math.abs(v-d[i]))}`);
}
images.dispose();
console.log('done');
