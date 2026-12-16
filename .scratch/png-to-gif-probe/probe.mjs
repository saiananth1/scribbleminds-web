import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for png->gif:
// identify(): PNG signature 0x89504e47 + 0x0d0a1a0a, walks chunks; acTL -> throw 'sequence'; first IDAT -> 'png'.
// readImages: MagickReadSettings{format:Png, frameCount:1} ping, validateFrames, read; per image:
//   autoOrient(); icc? transform to sRGB profile : colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single-image (png is still, 1 frame): resizeConversion(images[0], fields); encode ->
//   prepareOutput(gif) is a NO-OP in code (no jpg/avif/webp/tiff branch for gif), then image.write(MagickFormat.Gif).
//   verifyOutput re-identifies bytes as gif.
// Equivalence limits: Node uses repo x86 magick.wasm bytes with initializeImageMagick(browser variant, same as
// worker wasmUrl init in image-worker.ts). sharp only CREATES fixtures and decodes/measures outputs in Node;
// it is not in the browser path. Byte/pixel equality in-browser is asserted by tests/png-to-gif-landing.spec.ts
// (strict on desktop-chromium only, per sibling pattern), not proven here. ResourceLimits set by worker
// (width/height 4096, area 12.5MP) are not set here; fixtures are far below caps.

const W = 64, H = 32;
const raw = Buffer.alloc(W * H * 4);
function setPx(x, y, r, g, b, a) { const o = (y * W + x) * 4; raw[o]=r; raw[o+1]=g; raw[o+2]=b; raw[o+3]=a; }
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (x < 16) setPx(x, y, 186, 44, 122, 255);        // band A opaque
  else if (x < 32) setPx(x, y, 96, 204, 64, 0);      // band B fully transparent, colour under alpha
  else if (x < 48) setPx(x, y, 18, 176, 92, 127);   // band C alpha 127 (just below half)
  else setPx(x, y, 28, 88, 214, 128);               // band D alpha 128 (exactly half)
}
function pxFrom(data, info, x, y) { const o=(y*info.width+x)*info.channels; return [...data.subarray(o,o+4)]; }
async function describePng(bytes, label) {
  console.log(label, 'bytes', bytes.length, 'sig', [...bytes.subarray(0,8)].map(b=>b.toString(16).padStart(2,'0')).join(' '));
  console.log(label, 'meta', JSON.stringify(await sharp(bytes).metadata()));
  // chunk walk mirror of identify()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii=(o,s)=>Buffer.from(bytes.subarray(o,o+s)).toString('ascii');
  let kinds=[];
  if (bytes.length>=12 && view.getUint32(0)===0x89504e47) {
    for (let off=8; off+12<=bytes.length;) { const len=view.getUint32(off), type=ascii(off+4,4); kinds.push(type); if(type==='acTL'){console.log(label,'identify: acTL before IDAT => sequence error'); break;} if(type==='IDAT'){console.log(label,'identify: IDAT => png; chunks so far', kinds.join(',')); break;} off+=12+len; }
  }
  const d = await sharp(bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  console.log(label, 'rawinfo', JSON.stringify(d.info));
  for (const [x,y] of [[8,16],[24,16],[40,16],[56,16],[0,0],[63,31]]) if(x<d.info.width&&y<d.info.height) console.log(`${label} pixel ${x},${y}`, pxFrom(d.data,d.info,x,y));
  return d;
}

// 1) Main RGBA PNG fixture via sharp (lossless PNG encode of raw)
const png = await sharp(raw, {raw:{width:W,height:H,channels:4}}).png().toBuffer();
await writeFile(fileURLToPath(new URL('./bands.png', import.meta.url)), png);
await describePng(png, 'FIXTURE PNG');

// 2) Palette PNG variant: same bands quantized to palette by sharp
let palPng;
try {
  palPng = await sharp(raw, {raw:{width:W,height:H,channels:4}}).png({palette:true, colours:16}).toBuffer();
  console.log('palette png encode OK bytes', palPng.length, JSON.stringify(await sharp(palPng).metadata()));
  await describePng(palPng, 'PALETTE PNG input');
} catch(e){ console.log('palette png FAILED', e.message); }

// 3) Grayscale PNG variant
const grayRaw = Buffer.alloc(32*16);
for (let i=0;i<grayRaw.length;i++) grayRaw[i]= (i%32)*8;
let grayPng;
try {
  grayPng = await sharp(grayRaw, {raw:{width:32,height:16,channels:1}}).png().toBuffer();
  console.log('gray png encode OK bytes', grayPng.length, JSON.stringify(await sharp(grayPng).metadata()));
  const d = await sharp(grayPng).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  console.log('gray png decoded pixels (0,0)(8,0)(31,0)', [0,8,31].map(x=>pxFrom(d.data,d.info,x,0)));
} catch(e){ console.log('gray png FAILED', e.message); }

// 4) APNG sequence mirror: construct acTL chunk insertion? Minimal: patch a copy inserting acTL chunk before IDAT and check mirror logic only (not a valid APNG decode).
{
  // Find IDAT offset
  const view=new DataView(png.buffer,png.byteOffset,png.byteLength);
  let idatOff=-1; const ascii=(o,s)=>Buffer.from(png.subarray(o,o+s)).toString('ascii');
  for(let off=8;off+12<=png.length;){const len=view.getUint32(off),type=ascii(off+4,4); if(type==='IDAT'){idatOff=off;break;} off+=12+len;}
  console.log('IDAT chunk offset in fixture PNG', idatOff);
  // acTL payload: num_frames(4)=2, num_plays(4)=0 ; CRC computed simply (zlib crc via sharp? use manual table)
  function crc32(buf){let table=crc32.table; if(!table){table=new Int32Array(256); for(let n=0;n<256;n++){let c=n; for(let k=0;k<8;k++) c=c&1?0xedb88320^(c>>>1):c>>>1; table[n]=c;} crc32.table=table;} let crc=-1; for(let i=0;i<buf.length;i++) crc=(crc>>>8)^table[(crc^buf[i])&0xff]; return (crc^-1)>>>0;}
  const payload=Buffer.alloc(8); payload.writeUInt32BE(2,0); payload.writeUInt32BE(0,4);
  const typeBuf=Buffer.from('acTL','ascii');
  const chunk=Buffer.alloc(12+8); chunk.writeUInt32BE(8,0); typeBuf.copy(chunk,4); payload.copy(chunk,8); chunk.writeUInt32BE(crc32(Buffer.concat([typeBuf,payload])),16);
  const apngLike=Buffer.concat([png.subarray(0,idatOff), chunk, png.subarray(idatOff)]);
  await writeFile(fileURLToPath(new URL('./apng-like.png', import.meta.url)), apngLike);
  console.log('apng-like bytes', apngLike.length, 'acTL inserted before IDAT => identify() mirror throws sequence before IDAT');
  await describePng(apngLike, 'APNG-LIKE (mirror identify only)');
}

// 5) MagickWASM x86 mirror
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK');

function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Png, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(label, 'ping len', images.length, 'w/h', images[0].width, images[0].height, 'depth', images[0].depth, 'colorSpace', String(images[0].colorSpace), 'profiles', images[0].profileNames, 'hasAlpha?', images[0].hasAlpha);
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) console.log(label, 'icc present (NOT taken for sharp fixtures with no ICC; code would transform)');
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(label,'set sRGB from', String(image.colorSpace)); image.colorSpace = ColorSpace.sRGB; }
    else console.log(label,'already sRGB, no icc');
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(label,'after strip/depth8', image.width, image.height, 'depth', image.depth, 'hasAlpha', image.hasAlpha);
  }
  return images;
}
function writeGif(images, label, widthField) {
  const image = images[0];
  if (widthField !== undefined && widthField !== null) {
    const scale = Math.min(widthField / image.width, Infinity);
    const tw = Math.max(1, Math.round(image.width*scale)), th = Math.max(1, Math.round(image.height*scale));
    image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
    console.log(label,'resized to', tw, th);
  }
  let out; image.write(MagickFormat.Gif, b=>{out=Uint8Array.from(b);});
  return out;
}
async function describeGif(bytes, label, samples) {
  console.log(label,'bytes',bytes.length,'header',Buffer.from(bytes.subarray(0,6)).toString('ascii'),'hex0-13',[...bytes.subarray(0,13)].map(b=>b.toString(16).padStart(2,'0')).join(' '));
  console.log(label,'meta',JSON.stringify(await sharp(bytes).metadata()));
  const packed=bytes[10]; console.log(label,'LSD packed@10',packed.toString(16),'GCT', (packed>>7)&1, 'entries', ((packed>>7)&1)?2**((packed&7)+1):0);
  const d=await sharp(bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  console.log(label,'rawinfo',JSON.stringify(d.info));
  for(const [x,y] of samples) if(x<d.info.width&&y<d.info.height) console.log(`${label} pixel ${x},${y}`, pxFrom(d.data,d.info,x,y));
  const seen=new Set(); for(let i=0;i<d.data.length;i+=4) seen.add(`${d.data[i]},${d.data[i+1]},${d.data[i+2]},${d.data[i+3]}`);
  console.log(label,'unique RGBA decoded',seen.size,[...seen].slice(0,24));
  return d;
}

{
  const images=readMirror(new Uint8Array(png),'MAIN');
  const gif=writeGif(images,'MAIN default');
  await writeFile(fileURLToPath(new URL('./bands.gif', import.meta.url)), gif);
  await describeGif(gif,'MAIN GIF',[[8,16],[24,16],[40,16],[56,16],[0,0],[15,31],[16,0],[31,31],[32,16],[47,16],[48,16],[63,31]]);
  images.dispose();
}
{
  const images=readMirror(new Uint8Array(png),'MAIN-W32');
  const gif=writeGif(images,'WIDTH32',32);
  await writeFile(fileURLToPath(new URL('./bands-w32.gif', import.meta.url)), gif);
  console.log('WIDTH32 GIF bytes',gif.length,'header',Buffer.from(gif.subarray(0,6)).toString('ascii'));
  console.log('WIDTH32 meta',JSON.stringify(await sharp(gif).metadata()));
  const d=await sharp(gif).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  for(const [x,y] of [[4,8],[12,8],[20,8],[28,8]]) if(x<d.info.width&&y<d.info.height) console.log(`WIDTH32 pixel ${x},${y}`,pxFrom(d.data,d.info,x,y));
  images.dispose();
}
if (palPng) {
  try{
    const images=readMirror(new Uint8Array(palPng),'PALETTE');
    const gif=writeGif(images,'PALETTE default');
    await writeFile(fileURLToPath(new URL('./palette.gif', import.meta.url)), gif);
    await describeGif(gif,'PALETTE->GIF',[[8,16],[24,16],[40,16],[56,16]]);
    images.dispose();
  }catch(e){console.log('PALETTE mirror FAILED',e.message);}
}
if (grayPng) {
  try{
    const images=readMirror(new Uint8Array(grayPng),'GRAY');
    const gif=writeGif(images,'GRAY default');
    await writeFile(fileURLToPath(new URL('./gray.gif', import.meta.url)), gif);
    await describeGif(gif,'GRAY->GIF',[[0,0],[8,0],[31,0],[16,8]]);
    images.dispose();
  }catch(e){console.log('GRAY mirror FAILED',e.message);}
}
// Alpha threshold finer probe: bands with alpha 1, 64, 127, 128, 254 on same colour 28,88,214 etc to find snap point exactly
{
  const aw=80, ah=16; const araw=Buffer.alloc(aw*ah*4); const alphas=[0,1,64,127,128,192,254,255]; const cols=[[200,10,10],[10,200,10],[10,10,200],[200,200,10],[200,10,200],[10,200,200],[120,60,180],[255,128,0]];
  for(let y=0;y<ah;y++)for(let x=0;x<aw;x++){const band=Math.floor(x/10); const o=(y*aw+x)*4; araw[o]=cols[band][0]; araw[o+1]=cols[band][1]; araw[o+2]=cols[band][2]; araw[o+3]=alphas[band];}
  const apng=await sharp(araw,{raw:{width:aw,height:ah,channels:4}}).png().toBuffer();
  console.log('ALPHA-SWEEP png bytes',apng.length);
  const images=readMirror(new Uint8Array(apng),'ALPHA-SWEEP');
  const gif=writeGif(images,'ALPHA-SWEEP default');
  await writeFile(fileURLToPath(new URL('./alpha-sweep.gif', import.meta.url)), gif);
  const d=await sharp(gif).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  alphas.forEach((a,i)=>{const x=i*10+5,y=8; console.log(`ALPHA-SWEEP input alpha ${a} colour ${cols[i]} -> gif pixel ${x},${y}`, pxFrom(d.data,d.info,x,y));});
  console.log('ALPHA-SWEEP gif bytes',gif.length,'header',Buffer.from(gif.subarray(0,6)).toString('ascii'));
  images.dispose();
}
// Gradient >256 colours: 64x64 r=x*4 (64 vals), g=y*4 (64 vals), b=128 => 4096 unique opaque colours
{
  const gw=64, gh=64; const graw=Buffer.alloc(gw*gh*4);
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){const o=(y*gw+x)*4; graw[o]=x*4; graw[o+1]=y*4; graw[o+2]=128; graw[o+3]=255;}
  const gpng=await sharp(graw,{raw:{width:gw,height:gh,channels:4}}).png().toBuffer();
  const uniqIn=new Set(); for(let i=0;i<graw.length;i+=4) uniqIn.add(`${graw[i]},${graw[i+1]},${graw[i+2]},${graw[i+3]}`);
  console.log('GRADIENT input png bytes',gpng.length,'unique input colours',uniqIn.size);
  await writeFile(fileURLToPath(new URL('./gradient.png', import.meta.url)), gpng);
  const images=readMirror(new Uint8Array(gpng),'GRADIENT');
  const gif=writeGif(images,'GRADIENT default');
  await writeFile(fileURLToPath(new URL('./gradient.gif', import.meta.url)), gif);
  console.log('GRADIENT gif bytes',gif.length,'header',Buffer.from(gif.subarray(0,6)).toString('ascii'),'meta',JSON.stringify(await sharp(gif).metadata()));
  const d=await sharp(gif).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const seen=new Set(); for(let i=0;i<d.data.length;i+=4) seen.add(`${d.data[i]},${d.data[i+1]},${d.data[i+2]},${d.data[i+3]}`);
  console.log('GRADIENT unique RGBA decoded',seen.size);
  for(const [x,y] of [[0,0],[16,16],[32,32],[63,63],[63,0],[0,63]]) console.log(`GRADIENT gif pixel ${x},${y} (input ${x*4},${y*4},128,255)`, pxFrom(d.data,d.info,x,y));
  const packed=gif[10]; console.log('GRADIENT LSD packed@10',packed.toString(16),'GCT entries', ((packed>>7)&1)?2**((packed&7)+1):0);
  images.dispose();
}
console.log('done');
