import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for bmp->gif:
// identify(): bytes[0..2]=='BM' && length>54 -> 'bmp' (line 157)
// readImages: MagickReadSettings{format:Bmp, frameCount:1} ping, validateFrames, read;
//   per image: autoOrient(); icc? transform to sRGB profile : colorSpace!=sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single-image branch (BMP is still, images.length===1): resizeConversion(images[0], fields); encode -> prepareOutput(gif) is a NO-OP in code (branches only for jpg/avif/webp/tiff, lines 261-274), then image.write(MagickFormat.Gif). No explicit colors/dither/quality/transparent-color settings.
// Equivalence limits: Node uses repo x86 magick.wasm bytes; sharp only measures GIF outputs in Node, not in browser path. Browser equality asserted in tests spec only if probe supports (same WASM build, same code path).

function buildBmp24(W, H, fn) {
  const rowSize = Math.ceil((W * 3) / 4) * 4;
  const dataOffset = 54;
  const buf = Buffer.alloc(dataOffset + rowSize * H);
  buf.write('BM', 0, 'ascii');
  buf.writeUInt32LE(buf.length, 2);
  buf.writeUInt32LE(dataOffset, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(W, 18);
  buf.writeInt32LE(H, 22); // positive height = bottom-up rows
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(24, 28);
  buf.writeUInt32LE(0, 30); // BI_RGB
  buf.writeUInt32LE(rowSize * H, 34);
  buf.writeInt32LE(2835, 38); buf.writeInt32LE(2835, 42);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [r, g, b] = fn(x, y);
    const row = H - 1 - y; // bottom-up storage
    const off = dataOffset + row * rowSize + x * 3;
    buf[off] = b; buf[off+1] = g; buf[off+2] = r; // BGR
  }
  return buf;
}

function buildBmp32V4(W, H, fn) {
  const dibSize = 108; // BITMAPV4HEADER
  const dataOffset = 14 + dibSize;
  const rowSize = W * 4;
  const buf = Buffer.alloc(dataOffset + rowSize * H);
  buf.write('BM', 0, 'ascii');
  buf.writeUInt32LE(buf.length, 2);
  buf.writeUInt32LE(dataOffset, 10);
  buf.writeUInt32LE(dibSize, 14);
  buf.writeInt32LE(W, 18);
  buf.writeInt32LE(H, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(32, 28);
  buf.writeUInt32LE(3, 30); // BI_BITFIELDS
  buf.writeUInt32LE(rowSize * H, 34);
  buf.writeInt32LE(2835, 38); buf.writeInt32LE(2835, 42);
  // masks at offset 54: R,G,B,A
  buf.writeUInt32LE(0x00ff0000, 54); buf.writeUInt32LE(0x0000ff00, 58);
  buf.writeUInt32LE(0x000000ff, 62); buf.writeUInt32LE(0xff000000, 66);
  buf.write('sRGB', 70, 'ascii'); // CSType
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [r, g, b, a] = fn(x, y);
    const row = H - 1 - y;
    const off = dataOffset + row * rowSize + x * 4;
    buf[off] = b; buf[off+1] = g; buf[off+2] = r; buf[off+3] = a;
  }
  return buf;
}

function buildBmp32Info(W, H, fn) {
  const dataOffset = 54;
  const rowSize = W * 4;
  const buf = Buffer.alloc(dataOffset + rowSize * H);
  buf.write('BM', 0, 'ascii');
  buf.writeUInt32LE(buf.length, 2);
  buf.writeUInt32LE(dataOffset, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(W, 18); buf.writeInt32LE(H, 22);
  buf.writeUInt16LE(1, 26); buf.writeUInt16LE(32, 28);
  buf.writeUInt32LE(0, 30);
  buf.writeUInt32LE(rowSize * H, 34);
  buf.writeInt32LE(2835, 38); buf.writeInt32LE(2835, 42);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [r,g,b,a] = fn(x,y);
    const row = H-1-y; const off = dataOffset + row*rowSize + x*4;
    buf[off]=b; buf[off+1]=g; buf[off+2]=r; buf[off+3]=a;
  }
  return buf;
}

const W = 64, H = 32;
const zones24 = (x,y) => x < 32 ? [220,36,34] : (y < 16 ? [32,120,208] : [24,168,84]);
const zonesAlpha = (x,y) => x < 32 ? [220,36,34,255] : (y < 16 ? [0,0,0,0] : [32,120,208,128]);

const bmp24 = buildBmp24(W,H,zones24);
console.log('BMP24 bytes', bmp24.length, 'sig', bmp24.subarray(0,2).toString('ascii'), 'bitcount', bmp24.readUInt16LE(28), 'compression', bmp24.readUInt32LE(30), 'dataOffset', bmp24.readUInt32LE(10), 'rowBytes', Math.ceil(W*3/4)*4);
await writeFile(fileURLToPath(new URL('./zones.bmp', import.meta.url)), bmp24);

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86 bytes) OK');

function readMirror(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Bmp, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(label, 'ping len', images.length, 'w/h', images[0].width, images[0].height, 'depth', images[0].depth, 'colorSpace', String(images[0].colorSpace), 'profiles', images[0].profileNames, 'hasAlpha', images[0].hasAlpha);
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) console.log(label, 'icc present (code would transform)');
    else if (image.colorSpace !== ColorSpace.sRGB) { console.log(label, 'set sRGB from', String(image.colorSpace)); image.colorSpace = ColorSpace.sRGB; }
    else console.log(label, 'already sRGB, no icc');
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(label, 'after strip/depth8', image.width, image.height, 'depth', image.depth, 'hasAlpha', image.hasAlpha, 'colorSpace', String(image.colorSpace));
    try {
      const rgba = image.getPixels((pc) => pc.toByteArray(0,0,image.width,image.height,'RGBA'));
      const px=(x,y)=>{const o=(y*image.width+x)*4; return [...rgba.subarray(o,o+4)];};
      console.log(label, 'decoded pixels (8,16)',px(8,16),'(40,8)',px(40,8),'(48,24)',px(48,24),'(0,0)',px(0,0),'(63,31)',px(63,31));
    } catch(e){ console.log(label, 'getPixels failed', e.message); }
  }
  return images;
}
function writeGif(images, label, widthField, heightField) {
  const image = images[0];
  if (widthField !== undefined || heightField !== undefined) {
    const scale = Math.min(widthField===undefined?Infinity:widthField/image.width, heightField===undefined?Infinity:heightField/image.height);
    const tw = Math.max(1, Math.round(image.width*scale)), th = Math.max(1, Math.round(image.height*scale));
    if (tw!==image.width||th!==image.height){ image.resize(new MagickGeometry(tw,th), FilterType.Lanczos); image.resetPage(); }
    console.log(label,'resized to',tw,th);
  }
  let out; image.write(MagickFormat.Gif, b=>{out=Uint8Array.from(b);});
  return out;
}
async function describeGif(rawBytes,label,points){
  const bytes = Buffer.from(rawBytes);
  const packed=bytes[10];
  console.log(label,'bytes',bytes.length,'header',bytes.subarray(0,6).toString('ascii'),'w',bytes.readUInt16LE(6),'h',bytes.readUInt16LE(8),'LSD packed@10',packed.toString(2).padStart(8,'0'),'GCT flag',(packed>>7)&1,'GCT entries',((packed>>7)&1)?2**((packed&7)+1):0,'bgIdx',bytes[11]);
  // find NETSCAPE / graphic control extensions crude scan for transparency flag
  let gceInfo=[];
  for(let i=0;i<bytes.length-8;i++){ if(bytes[i]===0x21&&bytes[i+1]===0xf9){ gceInfo.push({at:i, packed:bytes[i+3], transIdx:bytes[i+6]}); } }
  console.log(label,'GCEs',JSON.stringify(gceInfo));
  try{
    console.log(label,'meta',JSON.stringify(await sharp(bytes).metadata()));
    const d = await sharp(bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const px=(x,y)=>{const o=(y*d.info.width+x)*d.info.channels; return [...d.data.subarray(o,o+4)];};
    for(const [x,y] of (points||[[8,16],[40,8],[48,24]])) console.log(label,`pixel ${x},${y}`,px(x,y));
    const seen=new Map(); for(let i=0;i<d.data.length;i+=4){const k=`${d.data[i]},${d.data[i+1]},${d.data[i+2]},${d.data[i+3]}`; seen.set(k,(seen.get(k)||0)+1);}
    console.log(label,'unique RGBA',seen.size,[...seen.entries()].slice(0,20));
    return d;
  }catch(e){ console.log(label,'sharp describe failed',e.message); }
}

// Main 24-bit
{
  const images = readMirror(new Uint8Array(bmp24),'BMP24');
  const gif = writeGif(images,'BMP24-DEFAULT');
  await writeFile(fileURLToPath(new URL('./zones24.gif', import.meta.url)), gif);
  await describeGif(gif,'BMP24-DEFAULT-GIF',[[8,16],[0,0],[31,16],[40,8],[63,0],[40,24],[63,31]]);
  images.dispose();
}
{
  const images = readMirror(new Uint8Array(bmp24),'BMP24-W32');
  const gif = writeGif(images,'BMP24-W32',32);
  await writeFile(fileURLToPath(new URL('./zones24-w32.gif', import.meta.url)), gif);
  console.log('BMP24-W32 bytes',gif.length);
  await describeGif(gif,'BMP24-W32-GIF',[[4,8],[20,4],[24,12]]);
  images.dispose();
}

// Alpha probes
for (const [name, bytes] of [
  ['BMP32-V4', buildBmp32V4(W,H,zonesAlpha)],
  ['BMP32-INFO', buildBmp32Info(W,H,zonesAlpha)],
]) {
  console.log(name,'bytes',bytes.length,'bitcount',bytes.readUInt16LE(28),'compression',bytes.readUInt32LE(30),'dibSize',bytes.readUInt32LE(14));
  await writeFile(fileURLToPath(new URL(`./${name.toLowerCase()}.bmp`, import.meta.url)), bytes);
  try {
    const images = readMirror(new Uint8Array(bytes), name);
    const gif = writeGif(images, name+'-GIF');
    await writeFile(fileURLToPath(new URL(`./${name.toLowerCase()}.gif`, import.meta.url)), gif);
    await describeGif(gif, name+'-GIF',[[8,16],[40,8],[48,24],[0,0]]);
    images.dispose();
  } catch(e){ console.log(name,'FAILED',e.message); }
}

// Gradient >256 colours: 512x16, 512 distinct opaque colours
{
  const GW=512, GH=16;
  const gradFn=(x,y)=>{ const r=Math.floor(x/2); const g=100+(x%2)*80; const b=255-Math.floor(x/2); return [r,g,b]; };
  // distinct check
  const distinct=new Set(); for(let x=0;x<GW;x++) distinct.add(gradFn(x,0).join(','));
  console.log('GRADIENT distinct input colours',distinct.size);
  const bmpG = buildBmp24(GW,GH,gradFn);
  console.log('GRADIENT BMP bytes',bmpG.length);
  const images = readMirror(new Uint8Array(bmpG),'GRADIENT');
  const gif = writeGif(images,'GRADIENT-GIF');
  await writeFile(fileURLToPath(new URL('./gradient.gif', import.meta.url)), gif);
  await writeFile(fileURLToPath(new URL('./gradient.bmp', import.meta.url)), bmpG);
  const d = await describeGif(gif,'GRADIENT-GIF',[[0,0],[1,0],[64,0],[128,0],[255,0],[256,0],[511,0],[100,8]]);
  if(d){
    // max error vs input at sampled x (top row, decode is orientation: BMP bottom-up handled by decoder)
    const px=(x,y)=>{const o=(y*d.info.width+x)*d.info.channels; return [...d.data.subarray(o,o+4)];};
    let maxErr=0, samples=[];
    for(let x=0;x<GW;x+=32){ const out=px(x,0); const inp=gradFn(x,0); const err=Math.max(...inp.map((v,i)=>Math.abs(v-out[i]))); maxErr=Math.max(maxErr,err); samples.push({x,inp,out,err}); }
    console.log('GRADIENT samples every32',JSON.stringify(samples),'maxErrSampled',maxErr);
    // check GCT size from LSD
  }
  images.dispose();
}

// Bad bytes: ping behaviour in mirror (worker classify: non-Magick coded errors -> invalid; try/catch in readMirror caller maps like worker?)
try {
  const bad = new TextEncoder().encode('not a bmp at all........');
  const settings = new MagickReadSettings({ format: MagickFormat.Bmp, frameCount: 1 });
  const c = MagickImageCollection.create(); c.ping(bad, settings); console.log('BAD ping unexpectedly len',c.length); c.dispose();
} catch(e){ console.log('BAD ping throws:',e.message); }
// BMP with BM but garbage after header (length>54 identify would pass, ping fails?)
try {
  const buf=Buffer.alloc(100); buf.write('BM',0,'ascii'); buf.writeUInt32LE(100,2); buf.writeUInt32LE(54,10); buf.writeUInt32LE(40,14); buf.writeInt32LE(64,18); buf.writeInt32LE(32,22); buf.writeUInt16LE(1,26); buf.writeUInt16LE(24,28);
  const settings = new MagickReadSettings({ format: MagickFormat.Bmp, frameCount: 1 });
  const c = MagickImageCollection.create(); c.ping(buf, settings); console.log('TRUNC-BM ping len',c.length, c[0]?.width,c[0]?.height); c.dispose();
} catch(e){ console.log('TRUNC-BM ping throws:',e.message); }

// Oversize header: 4097x1 header-only BMP -> ping dims, validateFrames (code) checkDimensions would throw 'dimensions' before read.
try {
  const buf=Buffer.alloc(200); buf.write('BM',0,'ascii'); buf.writeUInt32LE(200,2); buf.writeUInt32LE(54,10); buf.writeUInt32LE(40,14); buf.writeInt32LE(4097,18); buf.writeInt32LE(1,22); buf.writeUInt16LE(1,26); buf.writeUInt16LE(24,28);
  const settings = new MagickReadSettings({ format: MagickFormat.Bmp, frameCount: 1 });
  const c = MagickImageCollection.create(); c.ping(buf, settings); console.log('OVERSIZE ping len',c.length, c[0]?.width,c[0]?.height,'checkDimensions(4097,1) maxDimension 4096 => code throws dimensions'); c.dispose();
} catch(e){ console.log('OVERSIZE ping throws:',e.message,'(worker classify: limit/exceeds/resource regex or coded dimensions)'); }

console.log('done');
