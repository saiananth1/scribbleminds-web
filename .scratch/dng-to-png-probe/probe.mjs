import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for dng->png (conversionDefinition('dng','png')):
// definition.ts: conversionDefinition('dng','png'); image-tool.ts: lossy = jpg|webp|avif only,
//   so fields = width,height ONLY (no quality field for png). inputNotes.dng / outputNotes.png.
// identify(): TIFF branch — II*\0 (0x49492a00) or MM\0* (0x4d4d002a); CR2 brand check at bytes 8-11
//   first; IFD0 tag 50706 (DNGVersion) => 'dng'; tag 262 ==2 => 'tiff'; else undefined; truncated IFD => undefined.
// worker: from !== expected('dng') => variantError(bytes,expected,name) ?? 'invalid'.
//   variantError: surveyTiff photometric!==2 or maxBits>8 => 'tiffVariant' message.
// readImages(from='dng'): MagickReadSettings{format:Dng, frameCount:1}; setDefine(Dng,'use-camera-wb',true);
//   ping; validateFrames (1..4096/side, <=12_500_000 px, also canvas); read; validateFrames again;
//   per image: autoOrient(); icc? transform to sRGB profile : colorSpace!==sRGB ? set sRGB;
//   resetPage(); strip(); depth=8.
// convert() single-image: resizeConversion fit-inside Lanczos (fields int 1..4096 or 'settings'; caps already checked pre-resize);
//   encode -> prepareOutput(to='png'): NO branch for png in code => no-op. No quality assignment, no alpha removal,
//   no lossless define, no compression setting. Alpha (if any) kept. write(Png) + verifyOutput identify(bytes)==='png'.
// Equivalence limits: Node uses repo x86 magick.wasm with initializeImageMagick (browser worker uses browser
//   wasm via URL and sets ResourceLimits 4096/12.5MP/memory caps instead of manual validateFrames mirror below).
//   sharp only decodes/measures outputs in Node; not in browser path. PNG byte counts are probe measurements
//   with this x86 build, not a promise for every runtime; browser equality is asserted by the Playwright spec, not proven here.
//   Decoded reference is captured via a separate read+PNG transport; final PNG is a second read+write, so
//   pixel-for-pixel equality between them is the lossless-after-development check for this fixture.

const SRC = fileURLToPath(new URL('../../tests/fixtures/image-tools/bayer.dng', import.meta.url));
const EXAMPLE = fileURLToPath(new URL('../../tests/fixtures/examples/dng-to-png/bayer.dng', import.meta.url));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const dng = await readFile(SRC);
await mkdir(fileURLToPath(new URL('../../tests/fixtures/examples/dng-to-png', import.meta.url)), { recursive: true });
await copyFile(SRC, EXAMPLE);
const example = await readFile(EXAMPLE);
console.log(`fixture src=${SRC} bytes=${dng.length} sha256=${sha(dng)}`);
console.log(`fixture example copy bytes=${example.length} sha256=${sha(example)} identical=${dng.equals(example)}`);
console.log('header 0..8:', [...dng.subarray(0,8)].map(b=>b.toString(16).padStart(2,'0')).join(' '), JSON.stringify(dng.subarray(0,4).toString('latin1')));

function tiffTag(bytes, tag){
  const count = bytes.readUInt16LE(8);
  for(let i=0;i<count;i++){ const e=10+i*12; if(bytes.readUInt16LE(e)===tag) return {type:bytes.readUInt16LE(e+2),count:bytes.readUInt32LE(e+4),at:e}; }
  return undefined;
}
console.log(`IFD0 offset=${dng.readUInt32LE(4)} count=${dng.readUInt16LE(8)} nextIFD=${dng.readUInt32LE(10+dng.readUInt16LE(8)*12)}`);
for (const tag of [256,257,258,259,262,273,274,277,278,279,284,330,33421,33422,50706,50710,50711,50714,50717,50721,50728,50778]) {
  const t=tiffTag(dng,tag);
  if(!t){ console.log(` tag ${tag}: ABSENT`); continue; }
  let shown='';
  if(t.type===1) shown=`bytes=[${[...dng.subarray(t.count<=4?t.at+8:t.count, (t.count<=4?t.at+8:t.count)+Math.min(t.count,9))]}]`;
  else if(t.type===3) shown=t.count===1?`short=${dng.readUInt16LE(t.at+8)}`:`shorts=[${[...Array(t.count)].map((_,j)=>dng.readUInt16LE(t.at+8+j*2))}]`;
  else if(t.type===4) shown=`long=${dng.readUInt32LE(t.at+8)}`;
  else if(t.type===5){ const at=dng.readUInt32LE(t.at+8); shown=`rationals=[${[...Array(t.count)].map((_,j)=>`${dng.readUInt32LE(at+j*8)}/${dng.readUInt32LE(at+j*8+4)}`)}]`; }
  else if(t.type===10){ const at=dng.readUInt32LE(t.at+8); shown=`srationals=[${[...Array(t.count)].map((_,j)=>`${dng.readInt32LE(at+j*8)}/${dng.readInt32LE(at+j*8+4)}`)}]`; }
  else if(t.type===2){ const at=dng.readUInt32LE(t.at+8); shown=`str=${JSON.stringify(dng.subarray(at,at+t.count).toString('latin1'))}`; }
  console.log(` tag ${tag} type=${t.type} count=${t.count} ${shown}`);
}
const stripOff=dng.readUInt32LE(tiffTag(dng,273).at+8);
console.log(`stripOffset=${stripOff} stripBytes=${dng.readUInt32LE(tiffTag(dng,279).at+8)}`);
for(const bx of [0,32,64]){
  const vals={R:new Set(),G:new Set(),B:new Set()};
  for(let y=0;y<64;y++)for(let x=bx;x<bx+32;x++){ const v=dng.readUInt16LE(stripOff+(y*96+x)*2); if(x%2===0&&y%2===0)vals.R.add(v); else if(x%2===1&&y%2===0)vals.G.add(v); else if(x%2===0&&y%2===1)vals.G.add(v); else vals.B.add(v); }
  console.log(` raw band x=${bx}..${bx+31}: R=${[...vals.R]} G=${[...vals.G]} B=${[...vals.B]}`);
}

function identifyMirror(bytes){
  if(bytes.length<12) return undefined;
  const ascii=(o,s)=>Buffer.from(bytes.subarray(o,o+s)).toString('ascii');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(view.getUint32(0)===0x89504e47&&view.getUint32(4)===0x0d0a1a0a){
    for(let off=8;off+12<=bytes.length;){ const len=view.getUint32(off),type=ascii(off+4,4); if(type==='acTL')throw new Error('sequence'); if(type==='IDAT')return 'png'; off+=12+len; }
    return undefined;
  }
  if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff) return 'jpg';
  if(ascii(0,2)==='BM'&&bytes.length>54) return 'bmp';
  const le=view.getUint32(0)===0x49492a00;
  if(le||view.getUint32(0)===0x4d4d002a){
    if(ascii(8,4)==='CR\x02\x00')return 'cr2';
    const ifd=view.getUint32(4,le);
    if(ifd>bytes.length-2)return undefined;
    const count=view.getUint16(ifd,le);
    if(ifd+2+count*12>bytes.length)return undefined;
    let rgb=false;
    for(let idx=ifd+2;idx<ifd+2+count*12;idx+=12){ const tag=view.getUint16(idx,le); if(tag===50706)return 'dng'; if(tag===262)rgb=view.getUint16(idx+8,le)===2; }
    return rgb?'tiff':undefined;
  }
  if(bytes.length>=16&&ascii(4,4)==='ftyp'){ const end=view.getUint32(0); const brands=[ascii(8,4)]; for(let o=16;o+4<=end;o+=4)brands.push(ascii(o,4)); if(brands.includes('avif'))return 'avif'; }
  return undefined;
}
function surveyMirror(bytes){
  if(bytes.length<10)return undefined;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const le=view.getUint32(0)===0x49492a00; if(!le&&view.getUint32(0)!==0x4d4d002a)return undefined;
  const rs=o=>view.getUint16(o,le), rl=o=>view.getUint32(o,le);
  let next=rl(4),pages=0,photometric,maxBits=0;
  while(next>=8&&next+2<=bytes.length&&pages<1000){
    const count=rs(next),end=next+2+count*12; if(end+4>bytes.length)return undefined; pages++;
    for(let e=next+2;e<end;e+=12){ const tag=rs(e); if(tag!==258&&tag!==262)continue; const type=rs(e+2),total=rl(e+4); if(total<1||total>8)continue; let vals=[]; if(type===3&&total<=2)vals=[rs(e+8),rs(e+10)].slice(0,total); else if(type===4&&total===1)vals=[rl(e+8)]; else if(type===3){const at=rl(e+8); if(at+total*2>bytes.length)continue; for(let i=0;i<total;i++)vals.push(rs(at+i*2));} else continue; if(tag===262)photometric=vals[0]; else maxBits=Math.max(maxBits,...vals); }
    next=rl(end); if(next===0)break;
  }
  return pages>0?{pages,photometric,maxBitsPerSample:maxBits}:undefined;
}
function variantMirror(bytes){ const t=surveyMirror(bytes); return t&&((t.photometric!==undefined&&t.photometric!==2)||t.maxBitsPerSample>8)?'tiffVariant':undefined; }
console.log('identifyMirror(bayer.dng)=',identifyMirror(dng),'variant=',variantMirror(dng),'survey=',JSON.stringify(surveyMirror(dng)));
const textBytes=Buffer.from('not a dng file at all');
console.log('text: identify=',identifyMirror(textBytes),'variant=',variantMirror(textBytes),'-> invalid');
function synthTiff({photometric,bits,withDngVersion}){
  const tags=[[256,4,1,96],[257,4,1,64],[258,3,1,bits],[262,3,1,photometric]];
  if(withDngVersion)tags.push([50706,1,4,0x00000401]);
  tags.sort((a,b)=>a[0]-b[0]);
  const buf=Buffer.alloc(8+2+tags.length*12+4);
  buf.write('II*\0',0,'latin1'); buf.writeUInt32LE(8,4); buf.writeUInt16LE(tags.length,8);
  tags.forEach(([tag,type,n,val],i)=>{ const e=10+i*12; buf.writeUInt16LE(tag,e); buf.writeUInt16LE(type,e+2); buf.writeUInt32LE(n,e+4); if(type===3)buf.writeUInt16LE(val,e+8); else buf.writeUInt32LE(val,e+8); });
  buf.writeUInt32LE(0,10+tags.length*12); return buf;
}
const cfaNoVer=synthTiff({photometric:32803,bits:16,withDngVersion:false});
console.log(`synth CFA16 no50706: identify=${identifyMirror(cfaNoVer)} variant=${variantMirror(cfaNoVer)} -> tiffVariant`);
const pngSynth=await sharp({create:{width:8,height:8,channels:3,background:{r:12,g:34,b:56}}}).png().toBuffer();
console.log(`PNG bytes named .dng: identify=${identifyMirror(pngSynth)} variant=${variantMirror(pngSynth)} -> invalid`);

const wasm=new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm',import.meta.url))));
console.log('wasm x86 bytes',wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK');

function checkDims(w,h,label){ if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w>4096||h>4096||w*h>12_500_000) throw new Error(`dimensions ${label} ${w}x${h}`); }
function readMirror(bytes,label,{cameraWb=true}={}){
  const t0=Date.now();
  const settings=new MagickReadSettings({format:MagickFormat.Dng,frameCount:1});
  if(cameraWb)settings.setDefine(MagickFormat.Dng,'use-camera-wb',true);
  const images=MagickImageCollection.create();
  images.ping(bytes,settings);
  const p=images[0];
  console.log(`${label} ping(wb=${cameraWb}): len=${images.length} ${p.width}x${p.height} depth=${p.depth} cs=${String(p.colorSpace)} profiles=[${p.profileNames}] hasAlpha=${p.hasAlpha} format=${String(p.format)}`);
  checkDims(p.width,p.height,label+' ping');
  images.read(bytes,settings);
  for(const image of images){
    checkDims(image.width,image.height,label+' read');
    const before=`${image.width}x${image.height} cs=${String(image.colorSpace)} profiles=[${image.profileNames}] alpha=${image.hasAlpha}`;
    image.autoOrient();
    console.log(`${label} autoOrient: ${before} -> ${image.width}x${image.height}`);
    if(image.profileNames.includes('icc')){ console.log(`${label} icc present: transform to sRGB (branch not exercised for fixture)`); }
    else if(image.colorSpace!==ColorSpace.sRGB){ console.log(`${label} cs ${String(image.colorSpace)} -> set sRGB`); image.colorSpace=ColorSpace.sRGB; }
    else console.log(`${label} already sRGB`);
    image.resetPage(); image.strip(); image.depth=8;
    console.log(`${label} after strip/depth8: ${image.width}x${image.height} depth=${image.depth} alpha=${image.hasAlpha} cs=${String(image.colorSpace)} profiles=[${image.profileNames}] ms=${Date.now()-t0}`);
  }
  return images;
}
function writePng(img,label){
  let out; img.write(MagickFormat.Png,b=>{out=Uint8Array.from(b);});
  console.log(`${label} PNG write: bytes=${out.length} identifyMirror=${identifyMirror(out)} sig=${[...out.subarray(0,8)].map(b=>b.toString(16).padStart(2,'0')).join(' ')} sha256=${sha(Buffer.from(out))}`);
  return Buffer.from(out);
}
async function rawInfo(buf){ return sharp(buf).ensureAlpha().raw().toBuffer({resolveWithObject:true}); }
function at(d,x,y){ const o=(y*d.info.width+x)*d.info.channels; return [...d.data.subarray(o,o+4)]; }
function convertPngMirror(images,label,{width,height}={}){
  const image=images[0];
  if(width!==undefined||height!==undefined){
    const scale=Math.min(width===undefined?Infinity:width/image.width,height===undefined?Infinity:height/image.height);
    const tw=Math.max(1,Math.round(image.width*scale)),th=Math.max(1,Math.round(image.height*scale));
    checkDims(tw,th,label+' resize');
    console.log(`${label} resizeConversion fit-inside -> ${tw}x${th} (scale=${scale})`);
    if(tw!==image.width||th!==image.height){ image.resize(new MagickGeometry(tw,th),FilterType.Lanczos); image.resetPage(); }
  } else console.log(`${label} no resize (blank size)`);
  // prepareOutput('png'): no branch => no-op. Log state that would be changed by jpg/avif/webp branches:
  console.log(`${label} prepareOutput(png)=noop: quality field untouched (no quality param exists for this pair), alpha=${image.hasAlpha} depth=${image.depth}`);
  return writePng(image,label);
}
async function describePng(buf,label,ref=null){
  const meta=await sharp(buf).metadata();
  console.log(`${label} sharp meta: format=${meta.format} mediaType=${meta.mediaType} ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} alpha=${meta.alpha} space=${meta.space} depth=${meta.depth} channels=${meta.channels} compression=${meta.compression} pages=${meta.pages}`);
  const d=await rawInfo(buf);
  console.log(`${label} raw info ${d.info.width}x${d.info.height} ch=${d.info.channels}`);
  if(ref&&d.info.width===ref.info.width&&d.info.height===ref.info.height){
    let mx=0,diffPx=0;
    for(let y=0;y<d.info.height;y++)for(let x=0;x<d.info.width;x++){ const a=at(d,x,y),b=at(ref,x,y); let any=false; for(let c=0;c<4;c++){ const df=Math.abs(a[c]-b[c]); if(df>mx)mx=df; if(df)any=true; } if(any)diffPx++; }
    console.log(`${label} vs decoded reference (separate read): maxAbs=${mx} differingPixels=${diffPx}/${d.info.width*d.info.height}`);
  }
  return {meta,d};
}

// decoded reference WITH wb
let decWithWb=null;
{
  const images=readMirror(new Uint8Array(dng),'DECODE-WB');
  const buf=writePng(images[0],'DECODE-WB transport');
  decWithWb=await rawInfo(buf);
  for(const [x,y] of [[16,32],[48,32],[80,32],[16,8],[48,56],[80,56],[31,32],[32,32],[63,32],[64,32],[0,0],[95,63]]) console.log(` DECODE-WB ${x},${y}=[${at(decWithWb,x,y)}]`);
  let start=0; const row=x=>at(decWithWb,x,32).slice(0,3).join(','); const runs=[];
  for(let x=1;x<=96;x++) if(x===96||row(x)!==row(start)){ runs.push(`x${start}-${x-1}=[${row(start)}]`); start=x; }
  console.log(` DECODE-WB y=32 runs: ${runs.join(' ')}`);
  let diffRows=0; for(let y=0;y<64;y++)for(let x=0;x<96;x++){ if(at(decWithWb,x,y).some((v,i)=>v!==at(decWithWb,x,32)[i])) diffRows++; }
  console.log(` DECODE-WB differing from y=32 row: ${diffRows}/6144`);
  images.dispose();
}
// decoded WITHOUT wb
{
  const images=readMirror(new Uint8Array(dng),'DECODE-NOWB',{cameraWb:false});
  const buf=writePng(images[0],'DECODE-NOWB transport');
  const dec=await rawInfo(buf);
  let mx=0,diffPx=0;
  for(let y=0;y<64;y++)for(let x=0;x<96;x++){ const a=at(dec,x,y),b=at(decWithWb,x,y); if(a.some((v,i)=>v!==b[i]))diffPx++; for(let c=0;c<4;c++)mx=Math.max(mx,Math.abs(a[c]-b[c])); }
  console.log(`DECODE-NOWB vs WITH-WB: maxAbs=${mx} differingPixels=${diffPx}/6144`);
  images.dispose();
}
// Case A default final PNG
{
  const images=readMirror(new Uint8Array(dng),'A-def');
  const out=convertPngMirror(images,'A-def');
  await writeFile(fileURLToPath(new URL('./bayer.png',import.meta.url)),out);
  const r=await describePng(out,'A-def final',decWithWb);
  for(const [x,y] of [[16,32],[48,32],[80,32],[31,32],[32,32],[63,32],[64,32],[12,32],[36,32],[60,32],[84,32]]) console.log(` A-def ${x},${y}=[${at(r.d,x,y)}]`);
  images.dispose();
}
// Case B width 48
{
  const images=readMirror(new Uint8Array(dng),'B-w48');
  const out=convertPngMirror(images,'B-w48',{width:48});
  await writeFile(fileURLToPath(new URL('./bayer-w48.png',import.meta.url)),out);
  const r=await describePng(out,'B-w48 final',null);
  for(const [x,y] of [[8,16],[24,16],[40,16],[6,16],[18,16],[30,16],[42,16],[15,16],[16,16],[31,16],[32,16]]) console.log(` B-w48 ${x},${y}=[${at(r.d,x,y)}]`);
  // column runs at y=16
  let start=0; const row=x=>at(r.d,x,16).slice(0,3).join(','); const runs=[];
  for(let x=1;x<=48;x++) if(x===48||row(x)!==row(start)){ runs.push(`x${start}-${x-1}=[${row(start)}]`); start=x; }
  console.log(` B-w48 y=16 runs: ${runs.join(' ')}`);
  images.dispose();
}
// Case C height-only 32 (extra fit-inside check)
{
  const images=readMirror(new Uint8Array(dng),'C-h32');
  const out=convertPngMirror(images,'C-h32',{height:32});
  await writeFile(fileURLToPath(new URL('./bayer-h32.png',import.meta.url)),out);
  const r=await describePng(out,'C-h32 final',null);
  console.log(` C-h32 8,16=[${at(r.d,8,16)}] 24,16=[${at(r.d,24,16)}] 40,16=[${at(r.d,40,16)}]`);
  images.dispose();
}
// refusal pinned reads (probe only; browser refuses earlier at identify/variant)
for(const [label,bytes] of [['text',textBytes],['cfaNoVer',cfaNoVer],['pngAsDng',pngSynth]]){
  try{ const i=readMirror(new Uint8Array(bytes),`REFUSE-${label}`); i.dispose(); console.log(`REFUSE-${label} unexpectedly succeeded`);}catch(e){ console.log(`REFUSE-${label} threw: ${String(e?.message??e).slice(0,300)}`); }
}
console.log('done');
