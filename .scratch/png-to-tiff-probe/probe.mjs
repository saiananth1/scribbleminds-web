import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, CompressionMethod } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Probe mirrors src/tools/image/image-codecs.ts for png->tiff (conversionDefinition('png','tiff')):
// identify(): bytes<12 -> undefined; PNG signature 89 50 4E 47 0D 0A 1A 0A, then chunk walk from
// offset 8 (BE length, ascii type): 'acTL' before first 'IDAT' -> throw 'sequence'; first 'IDAT' -> 'png';
// walk ends without IDAT -> undefined (lines 142-155). Worker: from!==expected('png') ->
// variantError(bytes,'png',name) ?? 'invalid' (no png branch in variantError except tiff/psd/tga surveys).
// readImages(from=png): MagickReadSettings{format:Png, frameCount:1} (not animated), ping ->
// validateFrames (checkDimensions 1..4096/side, <=12_500_000 px, length<=48 trivially 1) -> read ->
// validate; per image autoOrient(); icc profile? transformColorSpace(srgbProfile) :
// colorSpace!==sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single image: resizeConversion fit-inside Lanczos (blank=no-op; fields whole 1..4096 else
// 'settings'; checkDimensions on target); encode -> prepareOutput(tiff) ONLY
//   image.settings.compression = CompressionMethod.Zip  (line 273)
//   no quality branch (quality field absent for lossless tiff in conversionDefinition), no alpha removal.
// verifyOutput: identify(bytes)==='tiff' else 'encode'. TIFF identify requires Photometric tag 262 == 2
//   (RGB) in IFD0 (lines 166-180), so a grayscale-photometric TIFF would fail verification.
// Output name (process-image.ts:125): base = name minus final extension, [/\\\x00-\x1f]->'_', trim,
//   empty->'image'; filename = base+'.tiff' (plain conversion, no suffix).
// Equivalence limits: Node init with repo x86 magick.wasm (same build bytes the worker loads via URL).
//   sharp builds/measures PNG fixtures and decodes TIFF outputs only; sharp is not in the browser path.
//   Browser byte equality is NOT proven alone; live spec asserts Chromium-strict byte lengths only if
//   probe passes are stable, and in every project TIFF header/tags, format, dims, exact pixels vs decoded PNG.

const FIX = (n) => fileURLToPath(new URL(`../../tests/fixtures/examples/png-to-tiff/${n}`, import.meta.url));
const SIB = (n) => fileURLToPath(new URL(`../../tests/fixtures/examples/png-to-avif/${n}`, import.meta.url));
const OUT = (n) => fileURLToPath(new URL(`./${n}`, import.meta.url));
await mkdir(fileURLToPath(new URL('.', import.meta.url)), { recursive: true });

const fixtures = {};
for (const n of ['bands.png','palette.png','gray.png']) {
  const a = await readFile(FIX(n)); const b = await readFile(SIB(n));
  fixtures[n] = a;
  console.log(n, a.length, 'identical-to-png-to-avif?', Buffer.compare(a,b)===0,
    'sig', a.subarray(0,8).toString('hex'), 'w', a.readUInt32BE(16), 'h', a.readUInt32BE(20),
    'bitDepth', a[24], 'colorType', a[25], 'interlace', a[28]);
  console.log(' sharp meta', JSON.stringify(await sharp(a).metadata().then(m=>({format:m.format,width:m.width,height:m.height,space:m.space,channels:m.channels,depth:m.depth,isPalette:m.isPalette,hasAlpha:m.hasAlpha,bitsPerSample:m.bitsPerSample}))));
}

// ---- identify mirror ----
function identifyMirror(bytes) {
  if (bytes.length < 12) return undefined;
  const ascii = (o,s)=>Buffer.from(bytes.subarray(o,o+s)).toString('ascii');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0)===0x89504e47 && view.getUint32(4)===0x0d0a1a0a) {
    for(let offset=8; offset+12<=bytes.length;) {
      const len=view.getUint32(offset); const type=ascii(offset+4,4);
      if(type==='acTL') throw new Error('sequence');
      if(type==='IDAT') return 'png';
      offset += 12+len;
    }
    return undefined;
  }
  // TIFF branch mirror (for verifyOutput on outputs)
  const le = view.getUint32(0)===0x49492a00;
  if (le || view.getUint32(0)===0x4d4d002a) {
    const ifd=view.getUint32(4,le);
    if(ifd>bytes.length-2) return undefined;
    const count=view.getUint16(ifd,le);
    if(ifd+2+count*12>bytes.length) return undefined;
    let rgb=false;
    for(let i=ifd+2;i<ifd+2+count*12;i+=12){ if(view.getUint16(i,le)===262) rgb=view.getUint16(i+8,le)===2; }
    return rgb?'tiff':undefined;
  }
  if (bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff) return 'jpg';
  return undefined;
}

// ---- chunk helpers ----
const CRC_TABLE=(()=>{const t=new Int32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c;}return t;})();
function crc32(buf){let c=0xffffffff;for(const byte of buf)c=CRC_TABLE[(c^byte)&0xff]^(c>>>8);return (c^0xffffffff)>>>0;}
function makeChunk(type,data){const len=Buffer.alloc(4);len.writeUInt32BE(data.length);const body=Buffer.concat([Buffer.from(type,'ascii'),data]);const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(body));return Buffer.concat([len,body,crc]);}
function insertBefore(buf,target,chunk){let o=8;while(o+12<=buf.length){const len=buf.readUInt32BE(o);const type=buf.subarray(o+4,o+8).toString('ascii');if(type===target)return Buffer.concat([buf.subarray(0,o),chunk,buf.subarray(o)]);o+=12+len;}throw new Error('not found '+target);}
function chunkTypes(buf){const out=[];let o=8;while(o+12<=buf.length){const len=buf.readUInt32BE(o);out.push(buf.subarray(o+4,o+8).toString('ascii'));o+=12+len;if(out[out.length-1]==='IEND')break;}return out;}

// acTL APNG-like + eXIf6 + interlaced probe-only variants
const actlData=Buffer.alloc(8);actlData.writeUInt32BE(2,0);actlData.writeUInt32BE(0,4);
const apngLike=insertBefore(fixtures['bands.png'],'IDAT',makeChunk('acTL',actlData));
await writeFile(OUT('bands-actl.png'),apngLike);
function exifPayload(orientation){const b=Buffer.alloc(26);b.write('II',0,'ascii');b.writeUInt16LE(42,2);b.writeUInt32LE(8,4);b.writeUInt16LE(1,8);b.writeUInt16LE(0x0112,10);b.writeUInt16LE(3,12);b.writeUInt32LE(1,14);b.writeUInt16LE(orientation,18);b.writeUInt32LE(0,22);return b;}
const exifPng=insertBefore(fixtures['bands.png'],'IDAT',makeChunk('eXIf',exifPayload(6)));
await writeFile(OUT('bands-exif6.png'),exifPng);
// interlaced via sharp progressive:true (sibling probe found {interlaced:true} is a no-op in sharp)
const rawBands=await sharp(fixtures['bands.png']).ensureAlpha().raw().toBuffer({resolveWithObject:true});
let interlacedPng=null;
for(const opts of [{progressive:true},{interlaced:true}]){
  const b=await sharp(rawBands.data,{raw:{width:64,height:32,channels:4}}).png(opts).toBuffer();
  console.log('interlace attempt',JSON.stringify(opts),'bytes',b.length,'interlaceByte',b[28],'colorType',b[25],'chunks',chunkTypes(b).join(','));
  if(b[28]===1){interlacedPng=b;break;}
}
if(interlacedPng) await writeFile(OUT('bands-interlaced.png'),interlacedPng);
console.log('apngLike chunks',chunkTypes(apngLike).join(','),'bytes',apngLike.length);
console.log('exif6 chunks',chunkTypes(exifPng).join(','),'bytes',exifPng.length);
for(const [label,bytes] of [['bands',fixtures['bands.png']],['palette',fixtures['palette.png']],['gray',fixtures['gray.png']],['text',Buffer.from('not a png file at all')],['acTL',apngLike],['eXIf6',exifPng],...(interlacedPng?[['interlaced',interlacedPng]]:[])]) {
  try{console.log(`identifyMirror(${label}) =`,identifyMirror(new Uint8Array(bytes)));}catch(e){console.log(`identifyMirror(${label}) threw`,e.message);}
}
const sigNoIdat=Buffer.concat([fixtures['bands.png'].subarray(0,8),Buffer.from([0,0,0,0]),Buffer.from('IHDR'),Buffer.alloc(13),Buffer.alloc(4)]);
console.log('identifyMirror(sig-no-IDAT, truncated IHDR only) =',identifyMirror(new Uint8Array(sigNoIdat)));

// ---- decoded PNG reference via sharp ----
async function decoded(pngBuf){
  const d=await sharp(pngBuf).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const px=(x,y)=>{const o=(y*d.info.width+x)*d.info.channels;return [...d.data.subarray(o,o+4)];};
  return {info:d.info,px};
}
for(const n of ['bands.png','palette.png','gray.png']){
  const r=await decoded(fixtures[n]);
  console.log(`decodedPNG ${n}: ${r.info.width}x${r.info.height} ch=${r.info.channels} (8,16)=[${r.px(8,16)}] (24,16)=[${r.px(24,16)}] (40,16)=[${r.px(40,16)}] (56,16)=[${r.px(56,16)}] (0,0)=[${r.px(0,0)}] (63,31)=[${r.px(63,31)}]`);
}

// ---- magick x86 ----
const wasm=new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm',import.meta.url))));
console.log('wasm x86 bytes',wasm.length,'CompressionMethod.Zip=',CompressionMethod.Zip);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK');

function checkDims(w,h){if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w>4096||h>4096||w*h>12_500_000)throw new Error('dimensions');}

function surveyTiff(bytes,label){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const le=view.getUint32(0)===0x49492a00;
  console.log(`${label} TIFF header hex=${Buffer.from(bytes.subarray(0,8)).toString('hex')} le=${le} magic=${le?view.getUint16(2,true):view.getUint16(2,false)} identifyMirror=`,(()=>{try{return identifyMirror(bytes);}catch(e){return 'throw:'+e.message}})());
  const names={256:'ImageWidth',257:'ImageLength',258:'BitsPerSample',259:'Compression',262:'Photometric',273:'StripOffsets',277:'SamplesPerPixel',278:'RowsPerStrip',279:'StripByteCounts',284:'PlanarConfig',317:'Predictor',338:'ExtraSamples',339:'SampleFormat'};
  const tags={};let next=view.getUint32(4,le),pages=0;
  while(next>=8&&next+2<=bytes.length&&pages<10){
    const count=view.getUint16(next,le);pages++;
    console.log(` ${label} IFD${pages} @${next} entries=${count}`);
    for(let e=next+2;e<next+2+count*12;e+=12){
      const tag=view.getUint16(e,le),type=view.getUint16(e+2,le),total=view.getUint32(e+4,le);let val;
      if(type===3)val=total<=2?[view.getUint16(e+8,le),view.getUint16(e+10,le)].slice(0,total):(()=>{const at=view.getUint32(e+8,le);const a=[];for(let i=0;i<total;i++)a.push(view.getUint16(at+i*2,le));return a;})();
      else if(type===4)val=total===1?[view.getUint32(e+8,le)]:(()=>{const at=view.getUint32(e+8,le);const a=[];for(let i=0;i<total;i++)a.push(view.getUint32(at+i*4,le));return a;})();
      else if(type===1||type===7)val=[view.getUint8(e+8)];
      else val=`type${type} total${total}`;
      tags[tag]=val;console.log(`   tag ${tag} ${names[tag]||''} =`,val);
    }
    next=view.getUint32(next+2+count*12,le);if(next===0)break;
  }
  console.log(` ${label} pages=${pages} tagsJSON=${JSON.stringify(tags)}`);
  return tags;
}

function readMirror(bytes,label){
  const settings=new MagickReadSettings({format:MagickFormat.Png,frameCount:1});
  const images=MagickImageCollection.create();
  images.ping(bytes,settings);
  const p=images[0];
  console.log(`${label} ping: len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${String(p.colorSpace)} profiles=[${p.profileNames}] hasAlpha=${p.hasAlpha} format=${String(p.format)}`);
  checkDims(p.width,p.height);
  images.read(bytes,settings);
  // validateFrames second pass mirror (per-image + canvas)
  checkDims(images[0].width,images[0].height);
  for(const image of images){
    const before=`${image.width}x${image.height}`;
    console.log(`${label} pre-autoOrient profiles=[${image.profileNames}] orientation=${String(image.orientation)}`);
    image.autoOrient();
    console.log(`${label} autoOrient: ${before} -> ${image.width}x${image.height} orientation=${String(image.orientation)}`);
    if(image.profileNames.includes('icc')){
      const profile=Uint8Array.from(atob(srgbProfile),(b)=>b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
      console.log(`${label}: icc branch transformColorSpace(sRGB)`);
    } else if(image.colorSpace!==ColorSpace.sRGB){console.log(`${label} colorSpace ${String(image.colorSpace)} -> set sRGB`);image.colorSpace=ColorSpace.sRGB;}
    else console.log(`${label} already sRGB, no icc profile`);
    image.resetPage();image.strip();image.depth=8;
    console.log(`${label} after strip/depth8: ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} colorSpace=${String(image.colorSpace)} profiles=[${image.profileNames}] type=${String(image.type)}`);
  }
  return images;
}

function convertMirror(images,label,{width}={}){
  const image=images[0];
  if(width!==undefined){
    const scale=width/image.width;
    const tw=Math.max(1,Math.round(image.width*scale)),th=Math.max(1,Math.round(image.height*scale));
    checkDims(tw,th);
    if(tw!==image.width||th!==image.height){image.resize(new MagickGeometry(tw,th),FilterType.Lanczos);image.resetPage();}
    console.log(`${label} resized width=${width} -> ${tw}x${th} Lanczos`);
  }
  image.settings.compression=CompressionMethod.Zip; // prepareOutput tiff branch ONLY
  console.log(`${label} prepareOutput compression=${image.settings.compression} (Zip=${CompressionMethod.Zip}) quality=${image.quality} hasAlpha=${image.hasAlpha} depth=${image.depth}`);
  let out;image.write(MagickFormat.Tiff,(b)=>{out=Uint8Array.from(b);});
  let id;try{id=identifyMirror(out);}catch(e){id='throw:'+e.message;}
  console.log(`${label} verifyOutput identifyMirror(out)=${id} bytes=${out.length}`);
  return out;
}

async function describeTiff(bytes,label,refPngBuf,points){
  surveyTiff(bytes,label);
  console.log(`${label} sharp meta`,JSON.stringify(await sharp(bytes).metadata().then(m=>({format:m.format,width:m.width,height:m.height,pages:m.pages,space:m.space,channels:m.channels,depth:m.depth,hasAlpha:m.hasAlpha}))));
  const t=await decoded(bytes);
  for(const [x,y] of points)console.log(` ${label} pixel ${x},${y} = [${t.px(x,y)}]`);
  if(refPngBuf && t.info.width){
    const r=await decoded(refPngBuf);
    if(r.info.width===t.info.width&&r.info.height===t.info.height){
      let maxDiff=0,mismatches=0;
      for(let y=0;y<t.info.height;y++)for(let x=0;x<t.info.width;x++){
        const a=r.px(x,y),b=t.px(x,y);
        for(let c=0;c<4;c++){const d=Math.abs(a[c]-b[c]);if(d>maxDiff)maxDiff=d;if(d!==0)mismatches++;}
      }
      console.log(` ${label} EXACTNESS vs decoded PNG (same dims): maxAbsDiff=${maxDiff} mismatchedChannelSamples=${mismatches} of ${t.info.width*t.info.height*4}`);
    } else console.log(` ${label} dims differ from ref ${r.info.width}x${r.info.height} vs ${t.info.width}x${t.info.height} (no full compare)`);
  }
  return t;
}

// Case A bands blank
{
  const images=readMirror(new Uint8Array(fixtures['bands.png']),'A-bands');
  const out=convertMirror(images,'A-bands-blank');
  await writeFile(OUT('bands-magick.tiff'),out);
  await describeTiff(out,'A-bands-blank',fixtures['bands.png'],[[8,16],[24,16],[40,16],[56,16],[8,0],[63,31],[15,16],[16,16],[31,16],[32,16]]);
  images.dispose();
}
// Case B bands width32
{
  const images=readMirror(new Uint8Array(fixtures['bands.png']),'B-bands');
  const out=convertMirror(images,'B-bands-w32',{width:32});
  await writeFile(OUT('bands-magick-w32.tiff'),out);
  await describeTiff(out,'B-bands-w32',null,[[4,8],[12,8],[20,8],[28,8],[4,0],[31,15]]);
  images.dispose();
}
// Case C palette blank
{
  const images=readMirror(new Uint8Array(fixtures['palette.png']),'C-palette');
  const out=convertMirror(images,'C-palette-blank');
  await writeFile(OUT('palette-magick.tiff'),out);
  await describeTiff(out,'C-palette-blank',fixtures['palette.png'],[[8,16],[24,16],[40,16],[56,16],[0,0],[63,31]]);
  images.dispose();
}
// Case D gray blank
{
  const images=readMirror(new Uint8Array(fixtures['gray.png']),'D-gray');
  const out=convertMirror(images,'D-gray-blank');
  await writeFile(OUT('gray-magick.tiff'),out);
  await describeTiff(out,'D-gray-blank',fixtures['gray.png'],[[8,16],[24,16],[40,16],[56,16],[0,0],[63,31]]);
  images.dispose();
}
// Case E interlaced probe-only
if(interlacedPng){
  const images=readMirror(new Uint8Array(interlacedPng),'E-interlaced');
  const out=convertMirror(images,'E-interlaced-blank');
  await writeFile(OUT('bands-interlaced-magick.tiff'),out);
  await describeTiff(out,'E-interlaced-blank',fixtures['bands.png'],[[8,16],[24,16],[40,16],[56,16]]);
  images.dispose();
}
// Case F eXIf6 probe-only dims
{
  const images=readMirror(new Uint8Array(exifPng),'F-exif6');
  const out=convertMirror(images,'F-exif6-blank');
  console.log('F-exif6 TIFF bytes',out.length);
  surveyTiff(out,'F-exif6');
  console.log('F-exif6 sharp meta',JSON.stringify(await sharp(out).metadata().then(m=>({width:m.width,height:m.height,format:m.format,hasAlpha:m.hasAlpha}))));
  const t=await decoded(out);
  console.log(`F-exif6 decoded TIFF dims ${t.info.width}x${t.info.height} (0,0)=[${t.px(0,0)}] (31,63)=[${t.px(31,63)}]`);
  images.dispose();
}
// Case G corrupt IDAT (identify still png, read throws) — worker classify: inner catch in onmessage
// wraps convert/read? readImages is OUTSIDE inner try in worker (line 46), so its MagnickError goes to
// outer classifyError -> not in errors set, no limit word -> 'invalid'. Wait sibling avif landing says
// header/pixel damage reported with encode message. Check worker carefully in report; probe just logs throw.
{
  const corrupt=Buffer.from(fixtures['bands.png']);
  let o=8,idatOff=-1,idatLen=0;
  while(o+12<=corrupt.length){const len=corrupt.readUInt32BE(o);if(corrupt.subarray(o+4,o+8).toString('ascii')==='IDAT'){idatOff=o+8;idatLen=len;break;}o+=12+len;}
  for(let i=0;i<Math.min(idatLen,24);i++)corrupt[idatOff+i]^=0xff;
  try{console.log('G-corrupt identifyMirror =',identifyMirror(new Uint8Array(corrupt)));}catch(e){console.log('G-corrupt identify threw',e.message);}
  try{const im=readMirror(new Uint8Array(corrupt),'G-corrupt');im.dispose();console.log('G-corrupt unexpectedly succeeded');}
  catch(e){console.log('G-corrupt readMirror threw:',String(e?.message??e).slice(0,300),'related=',e.relatedErrors?.map(r=>String(r.message).slice(0,160)));}
}
// Case H over-cap PNG 4097x4 (ping reports dims? then checkDimensions 'dimensions')
{
  const w=4097,h=4;
  const raw=Buffer.alloc(w*h*4,255);
  const big=await sharp(raw,{raw:{width:w,height:h,channels:4}}).png().toBuffer();
  console.log('H-wide4097 png bytes',big.length,'identify',identifyMirror(new Uint8Array(big)));
  try{const im=readMirror(new Uint8Array(big),'H-wide4097');console.log('H-wide readMirror unexpectedly succeeded');im.dispose();}
  catch(e){console.log('H-wide readMirror threw:',String(e?.message??e).slice(0,300));}
}
// Case I bad bytes / jpg renamed (identify + worker expectation)
{
  const jpg=await sharp({create:{width:8,height:8,channels:3,background:{r:12,g:34,b:56}}}).jpeg().toBuffer();
  console.log('I-jpg-bytes identifyMirror =',identifyMirror(new Uint8Array(jpg)),'jpg header',jpg.subarray(0,3).toString('hex'));
  console.log('I-text identifyMirror =',identifyMirror(new Uint8Array(Buffer.from('not a png file at all'))));
}
// output-name mirror
for(const name of ['photo.png','my.photo.PNG','.png','a/b\\c.png','  spaced .png']){
  const base=name.replace(/\.[^.]+$/,'').replace(/[/\\\x00-\x1f]/g,'_').trim()||'image';
  console.log(`outputName(${JSON.stringify(name)}) = ${base}.tiff`);
}
console.log('done');
