import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Code refs (verified by reading):
//  src/tools/image/image-codecs.ts identify(): bmp iff bytes[0..2]=='BM' && length>54 (line 157). No depth/compression gate.
//  readImages(): format=Bmp, frameCount=1 (bmp not animated); ping -> validateFrames (checkDimensions 4096/12.5MP)
//    -> read -> validate; per image autoOrient(); icc->sRGB transform else colorSpace=sRGB; resetPage(); strip(); depth=8.
//  convert(to=png): images.length!=1||to not gif/webp -> resizeConversion(images[0]) (fit-inside Lanczos, blank=no-op,
//    optionalDimension int 1..4096 else 'settings'); encode() prepareOutput(): NO png branch (no-op, alpha kept, no quality).
//  image-worker.ts: identify mismatch -> 'invalid' (variantError has no bmp case); readImages throw -> outer classify
//    (errors set preserved e.g. 'dimensions', else MagickError limit-ish -> 'dimensions' else 'invalid');
//    convert throw classified 'invalid' -> rethrown as 'encode'.
//  formats.ts: accepts .bmp/image/bmp/image/x-bmp; maxInputBytes 16MiB, maxDimension 4096, maxPixels 12_500_000.
//  process-image.ts output name: base=name minus last extension, [/\\\x00-\x1f]->'_', trim, fallback 'image', +'.png'.

// ---------- BMP builders (hand-built, little-endian) ----------
function u16le(v){ const b=Buffer.alloc(2); b.writeUInt16LE(v); return b; }
function u32le(v){ const b=Buffer.alloc(4); b.writeUInt32LE(v>>>0); return b; }
function i32le(v){ const b=Buffer.alloc(4); b.writeInt32LE(v); return b; }

// pixels: rows top-to-bottom, each row array of [r,g,b] or [r,g,b,a] or palette index, per bpp.
function buildBmp({ width, height, bpp, pixels, topDown=false, header='info40', compression=0, palette=null, xppm=2835, yppm=2835 }) {
  const dibSize = header==='info40' ? 40 : header==='v4' ? 108 : header==='v5' ? 124 : 40;
  const trailingMasks = (header==='info40-bitfields') ? 16 : 0;
  const paletteBytes = palette ? palette.length*4 : 0;
  const bfOffBits = 14 + dibSize + trailingMasks + paletteBytes;
  const bytesPerPx = bpp/8;
  const stride = Math.floor((bpp*width+31)/32)*4;
  const imgSize = compression===1||compression===2 ? 0 : stride*height; // RLE handled separately
  const fileSize = bfOffBits + stride*height;
  const parts = [];
  // BITMAPFILEHEADER 14
  parts.push(Buffer.from('BM','ascii'), u32le(fileSize), u16le(0), u16le(0), u32le(bfOffBits));
  // DIB common part (first 40 bytes of info header)
  const dib = [];
  dib.push(u32le(dibSize), i32le(width), i32le(topDown ? -height : height), u16le(1), u16le(bpp),
    u32le(compression), u32le(imgSize), i32le(xppm), i32le(yppm),
    u32le(palette ? palette.length : 0), u32le(0));
  let dibBuf = Buffer.concat(dib); // 40 bytes
  if (header==='v4' || header==='v5') {
    const extra = Buffer.alloc(dibSize-40);
    // DIB offsets: redMask@40, green@44, blue@48, alpha@52, csType@56 ('sRGB'=0x73524742 LE);
    // extra buffer starts at DIB offset 40, so subtract 40. (First run wrote at 40/56 in extra -> garbage masks -> black.)
    extra.writeUInt32LE(0x00FF0000, 0); extra.writeUInt32LE(0x0000FF00, 4);
    extra.writeUInt32LE(0x000000FF, 8); extra.writeUInt32LE(0xFF000000, 12);
    extra.writeUInt32LE(0x73524742, 16);
    dibBuf = Buffer.concat([dibBuf, extra]);
  }
  parts.push(dibBuf);
  if (header==='info40-bitfields') {
    const masks = Buffer.alloc(16);
    masks.writeUInt32LE(0x00FF0000,0); masks.writeUInt32LE(0x0000FF00,4);
    masks.writeUInt32LE(0x000000FF,8); masks.writeUInt32LE(0xFF000000,12);
    parts.push(masks);
  }
  if (palette) {
    const pal = Buffer.alloc(palette.length*4);
    palette.forEach(([r,g,b],i)=>{ pal[i*4]=b; pal[i*4+1]=g; pal[i*4+2]=r; pal[i*4+3]=0; });
    parts.push(pal);
  }
  // pixel rows: bottom-up unless topDown
  const storedRows = topDown ? pixels : [...pixels].reverse();
  for (const row of storedRows) {
    const rowBuf = Buffer.alloc(stride);
    row.forEach((px,x)=>{
      const o = x*bytesPerPx;
      if (bpp===24) { rowBuf[o]=px[2]; rowBuf[o+1]=px[1]; rowBuf[o+2]=px[0]; }
      else if (bpp===32) { rowBuf[o]=px[2]; rowBuf[o+1]=px[1]; rowBuf[o+2]=px[0]; rowBuf[o+3]=px[3]??255; }
      else if (bpp===16) { const v=((px[0]>>3)<<10)|((px[1]>>3)<<5)|(px[2]>>3); rowBuf.writeUInt16LE(v,o); }
      else if (bpp===8) { rowBuf[o]=px; }
    });
    parts.push(rowBuf);
  }
  return Buffer.concat(parts);
}

function identifyBmpMirror(bytes){ // image-codecs.ts:157 only
  return bytes.length>=12 && bytes[0]===0x42 && bytes[1]===0x4d && bytes.length>54 ? 'bmp' : undefined;
}
function checkDimensionsMirror(w,h){
  if (!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w>4096||h>4096||w*h>12_500_000) throw new Error('dimensions');
}

// ---------- Magick mirror ----------
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick wasm x86 init OK', wasm.length);

function pxAt(buf, info, x, y){ const o=(y*info.width+x)*info.channels; return [...buf.subarray(o,o+info.channels)]; }
async function samples(label, buffer, points){
  const r = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  console.log(label, 'info', JSON.stringify(r.info));
  for (const [x,y] of points) console.log(' ', label, `${x},${y}`, pxAt(r.data,r.info,x,y));
  return r;
}

function magickMirror(bytes, {label, resizeWidth}={}) {
  const settings = new MagickReadSettings({ format: MagickFormat.Bmp, frameCount: 1 });
  const images = MagickImageCollection.create();
  try {
    images.ping(new Uint8Array(bytes), settings);
    const p = images[0];
    console.log(`${label}: ping len=${images.length} ${p.width}x${p.height} depth=${p.depth} colorSpace=${p.colorSpace} hasAlpha=${p.hasAlpha} profiles=${JSON.stringify(p.profileNames)} format=${p.format}`);
    checkDimensionsMirror(p.width, p.height);
    images.read(new Uint8Array(bytes), settings);
    for (const image of images) {
      image.autoOrient();
      if (image.profileNames.includes('icc')) {
        const profile = Uint8Array.from(atob(srgbProfile), (b)=>b.charCodeAt(0));
        image.transformColorSpace(new ColorProfile(profile));
      } else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
      image.resetPage(); image.strip(); image.depth = 8;
    }
    const image = images[0];
    console.log(`${label}: decoded ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha}`);
    if (resizeWidth !== undefined) {
      const scale = Math.min(resizeWidth/image.width, Infinity);
      const tw = Math.max(1, Math.round(image.width*scale)), th = Math.max(1, Math.round(image.height*scale));
      image.resize(new MagickGeometry(tw, th), FilterType.Lanczos); image.resetPage();
      console.log(`${label}: resize width=${resizeWidth} -> ${tw}x${th} Lanczos`);
    }
    let out; image.write(MagickFormat.Png, (b)=>{ out = Uint8Array.from(b); });
    return out;
  } finally { images.dispose(); }
}

// ---------- Fixture 1: bands24 (64x32, 24-bit bottom-up) ----------
// Vertical bands 16px: red, blue, green(top)/purple(bottom in band2), amber. Band2 lower half purple proves bottom-up order.
const W=64,H=32;
const RED=[220,36,34], BLUE=[34,84,220], GREEN=[36,180,90], PURPLE=[120,50,160], AMBER=[240,200,40];
const rows24=[];
for (let y=0;y<H;y++){ const row=[]; for (let x=0;x<W;x++){
  let c = x<16?RED : x<32?BLUE : x<48?(y<16?GREEN:PURPLE) : AMBER;
  row.push(c);
} rows24.push(row); }
const bands24 = buildBmp({width:W,height:H,bpp:24,pixels:rows24});
await mkdir(fileURLToPath(new URL('../../tests/fixtures/examples/bmp-to-png/', import.meta.url)), {recursive:true});
await writeFile(fileURLToPath(new URL('../../tests/fixtures/examples/bmp-to-png/bands.bmp', import.meta.url)), bands24);
console.log('\nbands24 bytes', bands24.length, 'identifyMirror', identifyBmpMirror(bands24), 'bfOffBits', bands24.readUInt32LE(10), 'dibSize', bands24.readUInt32LE(14), 'bpp', bands24.readUInt16LE(28), 'height', bands24.readInt32LE(22), 'stride(64*3=192,pad0)');
try { console.log(' sharp BMP meta', JSON.stringify(await sharp(bands24).metadata())); } catch(e){ console.log(' sharp cannot decode BMP:', e.message); }
const bands24Png = magickMirror(bands24, {label:'bands24'});
await writeFile(fileURLToPath(new URL('./bands-magick.png', import.meta.url)), bands24Png);
console.log(' bands24 MAGICK PNG bytes', bands24Png.length, 'meta', JSON.stringify(await sharp(bands24Png).metadata()));
await samples('bands24-PNG', bands24Png, [[8,8],[24,8],[40,8],[56,8],[8,24],[40,24],[56,24],[0,0],[63,31],[15,16],[48,16]]);
const bands24Fit = magickMirror(bands24, {label:'bands24-fit', resizeWidth:32});
await writeFile(fileURLToPath(new URL('./bands-magick-w32.png', import.meta.url)), bands24Fit);
console.log(' bands24 fit32 PNG bytes', bands24Fit.length, 'meta', JSON.stringify(await sharp(bands24Fit).metadata()));
await samples('bands24fit-PNG', bands24Fit, [[4,4],[12,4],[20,4],[28,4],[4,12],[20,12],[28,12],[4,2],[20,2],[20,14],[28,14]]);
// sharp-encoded PNG cross-check (pixels only)
const sharpPng24 = await sharp(bands24Png).png().toBuffer();
console.log(' sharp re-encode of magick PNG bytes (encoder-specific)', sharpPng24.length);

// ---------- Fixture 2: padded24 small 5x3 (row 15 bytes -> stride 16, 1 pad byte) + top-down variant ----------
const padPixels = [ // top row first (logical)
  [[255,0,0],[0,255,0],[0,0,255],[255,255,255],[0,0,0]],
  [[10,20,30],[40,50,60],[70,80,90],[100,110,120],[130,140,150]],
  [[200,100,50],[1,2,3],[254,253,252],[90,80,70],[11,22,33]],
];
const padded = buildBmp({width:5,height:3,bpp:24,pixels:padPixels});
await writeFile(fileURLToPath(new URL('../../tests/fixtures/examples/bmp-to-png/padded.bmp', import.meta.url)), padded);
console.log('\npadded24 bytes', padded.length, '(54+16*3=102 expected) rows stored bottom-up: first stored pixel bytes BGR of logical bottom-left [200,100,50] =', [...padded.subarray(54,57)], 'pad byte at 54+15=', padded[54+15]);
const paddedPng = magickMirror(padded, {label:'padded24'});
console.log(' padded MAGICK PNG bytes', paddedPng.length, 'meta', JSON.stringify(await sharp(paddedPng).metadata()));
await samples('padded-PNG', paddedPng, [[0,0],[4,0],[0,2],[4,2],[2,1],[1,1]]);
const paddedTopDown = buildBmp({width:5,height:3,bpp:24,pixels:padPixels, topDown:true});
console.log('\ntopDown24 height field', paddedTopDown.readInt32LE(22));
try {
  const tdPng = magickMirror(paddedTopDown, {label:'topDown24'});
  console.log(' topDown PNG bytes', tdPng.length);
  await samples('topDown-PNG', tdPng, [[0,0],[4,0],[0,2],[4,2],[2,1]]);
} catch(e){ console.log(' topDown FAILED', e.message, e.relatedErrors?.map(r=>r.message)); }

// ---------- Fixture 3: 32-bit alpha variants ----------
const ABANDS=[[220,36,34,255],[34,84,220,255],[36,180,90,128],[0,0,0,0]];
const rows32=[];
for (let y=0;y<H;y++){ const row=[]; for (let x=0;x<W;x++) row.push(ABANDS[Math.floor(x/16)]); rows32.push(row); }
for (const hdr of ['info40','info40-bitfields','v4','v5']) {
  const bmp = buildBmp({width:W,height:H,bpp:32,pixels:rows32, header:hdr, compression: hdr==='info40'?0:3});
  console.log(`\nalpha32[${hdr}] bytes`, bmp.length, 'bfOffBits', bmp.readUInt32LE(10), 'dibSize', bmp.readUInt32LE(14), 'bpp', bmp.readUInt16LE(28), 'compression', bmp.readUInt32LE(30));
  try {
    const png = magickMirror(bmp, {label:`alpha32-${hdr}`});
    console.log(` alpha32[${hdr}] PNG bytes`, png.length, 'meta', JSON.stringify(await sharp(png).metadata()));
    await samples(`alpha32-${hdr}-PNG`, png, [[8,16],[24,16],[40,16],[56,16],[8,0],[63,31]]);
    if (hdr==='info40') await writeFile(fileURLToPath(new URL('../../tests/fixtures/examples/bmp-to-png/bands-alpha.bmp', import.meta.url)), bmp); // plain 40-byte BI_RGB 32-bit fixture
  } catch(e){ console.log(` alpha32[${hdr}] FAILED`, e.message, e.relatedErrors?.map(r=>r.message)); }
}

// ---------- Fixture 4: 8-bit palette ----------
const palette=[[220,36,34],[34,84,220],[0,0,0],[255,255,255]];
const rows8=[];
for (let y=0;y<4;y++){ const row=[]; for (let x=0;x<8;x++) row.push(x<4?0:1); rows8.push(row); }
rows8[0]=[3,3,3,3,2,2,2,2]; // top row: white, black where palette idx 3/2
const bmp8 = buildBmp({width:8,height:4,bpp:8,pixels:rows8,palette});
console.log('\npalette8 bytes', bmp8.length, 'bfOffBits', bmp8.readUInt32LE(10), '(54+16=70)');
try {
  const png8 = magickMirror(bmp8,{label:'palette8'});
  console.log(' palette8 PNG bytes', png8.length, 'meta', JSON.stringify(await sharp(png8).metadata()));
  await samples('palette8-PNG', png8, [[0,0],[4,0],[0,3],[4,3]]);
} catch(e){ console.log(' palette8 FAILED', e.message, e.relatedErrors?.map(r=>r.message)); }

// ---------- Fixture 5: 16-bit 5-5-5 ----------
const rows16=[[ [255,0,0],[0,255,0],[0,0,255],[255,255,255] ],[ [128,64,32],[0,0,0],[255,255,0],[0,255,255] ]];
const bmp16 = buildBmp({width:4,height:2,bpp:16,pixels:rows16});
console.log('\nbpp16 bytes', bmp16.length);
try {
  const png16 = magickMirror(bmp16,{label:'bpp16'});
  console.log(' bpp16 PNG bytes', png16.length, 'meta', JSON.stringify(await sharp(png16).metadata()));
  await samples('bpp16-PNG', png16, [[0,0],[1,0],[2,0],[3,0],[0,1],[1,1],[2,1],[3,1]]);
} catch(e){ console.log(' bpp16 FAILED', e.message, e.relatedErrors?.map(r=>r.message)); }

// ---------- Fixture 5b: RLE8 (compression=1, 8-bit palette) ----------
// Logical rows top-down: row0 [3,3,3,3,2,2,2,2], rows1-3 [0,0,0,0,1,1,1,1]; stored bottom-up.
// Each stored row: [4,a],[4,b],[0,0] end-of-line (6 bytes, even); then [0,1] end-of-bitmap.
{
  const rleStream = Buffer.from([4,0, 4,1, 0,0,  4,0, 4,1, 0,0,  4,0, 4,1, 0,0,  4,3, 4,2, 0,0,  0,1]);
  const parts=[Buffer.from('BM','ascii'), u32le(70+rleStream.length), u16le(0), u16le(0), u32le(70),
    u32le(40), i32le(8), i32le(4), u16le(1), u16le(8), u32le(1), u32le(rleStream.length), i32le(2835), i32le(2835), u32le(4), u32le(0)];
  const pal=Buffer.alloc(16); palette.forEach(([r,g,b],i)=>{pal[i*4]=b;pal[i*4+1]=g;pal[i*4+2]=r;});
  const rleBmp=Buffer.concat([...parts, pal, rleStream]);
  console.log('\nRLE8 bytes', rleBmp.length, 'stream', rleStream.length);
  try {
    const pngR = magickMirror(rleBmp,{label:'rle8'});
    console.log(' RLE8 PNG bytes', pngR.length, 'meta', JSON.stringify(await sharp(pngR).metadata()));
    await samples('RLE8-PNG', pngR, [[0,0],[4,0],[0,3],[4,3]]);
  } catch(e){ console.log(' RLE8 FAILED', e.message?.slice(0,160), e.relatedErrors?.map(r=>r.message?.slice(0,120))); }
}

// ---------- Fixture 6: dimension cap 4097x4 24-bit ----------
const wideRows = Array.from({length:4},()=>Array.from({length:4097},()=>[255,255,255]));
const wide = buildBmp({width:4097,height:4,bpp:24,pixels:wideRows});
console.log('\nwide4097 bytes', wide.length, 'identify', identifyBmpMirror(wide));
try { magickMirror(wide,{label:'wide4097'}); console.log(' wide: NO ERROR (unexpected)'); }
catch(e){ console.log(' wide4097 mirror error:', e.message, '(worker classify: dimensions is in errors set -> dimensions message)'); }

// ---------- Refusals ----------
const badText = Buffer.from('not a bmp, just text........'); // >? length
console.log('\nbadText bytes', badText.length, 'identifyMirror', identifyBmpMirror(badText), '(worker: undefined -> variantError none for bmp -> invalid)');
const longBad = Buffer.from('not a bmp at all, this is a longer piece of text over fifty four bytes long!!');
console.log('longBad bytes', longBad.length, 'identifyMirror', identifyBmpMirror(longBad));
const shortBm = Buffer.concat([Buffer.from('BM'), Buffer.alloc(18)]);
console.log('shortBM(20B) identifyMirror', identifyBmpMirror(shortBm), '(length>54 false -> invalid)');
const trunc = bands24.subarray(0, 100); // BM+>54 header claims 64x32, pixels truncated (stride192*32 needed)
console.log('truncated bands24 first100B identifyMirror', identifyBmpMirror(trunc));
try { magickMirror(trunc,{label:'truncated'}); console.log(' truncated: NO ERROR'); }
catch(e){ console.log(' truncated mirror error:', e.message?.slice(0,200), 'related:', e.relatedErrors?.map(r=>r.message?.slice(0,160))); console.log('  (worker: readImages throw -> classify: not in errors set; limit-ish? see message -> invalid or dimensions)'); }
// BM header but garbage DIB (dibSize bogus)
const garbage = Buffer.from(bands24); garbage.writeUInt32LE(9999,14);
console.log('garbageDibSize identifyMirror', identifyBmpMirror(garbage));
try { magickMirror(garbage,{label:'garbageDib'}); console.log(' garbageDib: NO ERROR'); }
catch(e){ console.log(' garbageDib mirror error:', e.message?.slice(0,200), 'related:', e.relatedErrors?.map(r=>r.message?.slice(0,160))); }

console.log('\ndone');
