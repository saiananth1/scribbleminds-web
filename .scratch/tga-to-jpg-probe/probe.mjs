import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, MagickColors, AlphaAction } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Hand-built TGAs. Header 18 bytes: idLen, cmapType, imageType, cmapSpec(5), xOrig, yOrig,
// width LE @12, height LE @14, pixelDepth @16, descriptor @17.
// Type 2 = uncompressed true-color. Pixels stored BGR(A). Descriptor bit5 (0x20) = top-origin
// (first stored row is top); cleared = bottom-origin (first stored row is bottom).
// Low nibble = alpha bits (8 for 32-bit).
const W = 64, H = 32;
const bandsRGBA = [[220,36,34,255],[34,84,220,255],[36,180,90,128],[0,0,0,0]];
const TOP = [238,190,36], BOTTOM = [110,48,170];

function buildTga({ w=W, h=H, depth, descriptor, imageType=2, pixelAt, footer=false, idBytes=null }) {
  const bpp = depth/8;
  const idLen = idBytes ? idBytes.length : 0;
  const size = 18 + idLen + w*h*bpp + (footer ? 26 : 0);
  const buf = Buffer.alloc(size, 0);
  buf[0] = idLen; buf[1] = 0; buf[2] = imageType;
  buf.writeUInt16LE(w, 12); buf.writeUInt16LE(h, 14);
  buf[16] = depth; buf[17] = descriptor;
  let off = 18;
  if (idBytes) { idBytes.copy(buf, off); off += idLen; }
  const topOrigin = (descriptor & 0x20) !== 0;
  const rightOrigin = (descriptor & 0x10) !== 0;
  for (let storedRow = 0; storedRow < h; storedRow++) {
    const y = topOrigin ? storedRow : h - 1 - storedRow; // display row
    for (let storedCol = 0; storedCol < w; storedCol++) {
      const x = rightOrigin ? w - 1 - storedCol : storedCol; // display col
      const c = pixelAt(x, y); // [r,g,b] or [r,g,b,a]
      buf[off++] = c[2]; buf[off++] = c[1]; buf[off++] = c[0];
      if (bpp === 4) buf[off++] = c[3] ?? 255;
    }
  }
  if (footer) {
    // 8 bytes offsets (0) + 'TRUEVISION-XFILE.' + 0x00 = 26 bytes
    buf.write('TRUEVISION-XFILE.', off + 8, 'ascii');
    buf[off + 25] = 0;
  }
  return buf;
}
const bandAt = (x) => bandsRGBA[Math.floor(x/16)];
const band24At = (x) => bandsRGBA[Math.floor(x/16)].slice(0,3);
const halvesAt = (x, y) => (y < 16 ? TOP : BOTTOM);

const fixtures = {
  // 32-bit, top-origin (0x28 = top + 8 alpha bits), vertical bands incl alpha 128 + transparent
  'bands': buildTga({ depth:32, descriptor:0x28, pixelAt:(x)=>bandAt(x) }),
  // 24-bit, top-origin (0x20), same bands opaque (green opaque, last band black)
  'bands24': buildTga({ depth:24, descriptor:0x20, pixelAt:(x)=>band24At(x) }),
  // 24-bit bottom-origin (0x00): top half amber, bottom half purple (displayed)
  'halves-bottom': buildTga({ depth:24, descriptor:0x00, pixelAt:halvesAt }),
  // 24-bit top-origin (0x20): same displayed picture, rows stored top first
  'halves-top': buildTga({ depth:24, descriptor:0x20, pixelAt:halvesAt }),
};

const fixtureDir = fileURLToPath(new URL('../../tests/fixtures/examples/tga-to-jpg/', import.meta.url));
await mkdir(fixtureDir, { recursive: true });
const scratchDir = fileURLToPath(new URL('./', import.meta.url));
for (const [k,v] of Object.entries(fixtures)) {
  await writeFile(fixtureDir + `${k}.tga`, v);
  console.log(`fixture ${k}.tga: ${v.length} B type=${v[2]} depth=${v[16]} descriptor=0x${v[17].toString(16)} w=${v.readUInt16LE(12)} h=${v.readUInt16LE(14)}`);
}

// --- scratch-only variants (not test fixtures) ---
// Footered 32-bit bands: +26 byte TGA 2.0 footer
const footed = buildTga({ depth:32, descriptor:0x28, pixelAt:(x)=>bandAt(x), footer:true });
// With image ID field (idLen=4)
const withId = buildTga({ depth:32, descriptor:0x28, pixelAt:(x)=>bandAt(x), idBytes:Buffer.from('test') });
// Right-origin (0x30 top-right): displayed left half red, right half blue; storage right-to-left
const rightOrigin = buildTga({ w:32, h:16, depth:24, descriptor:0x30, pixelAt:(x)=> x<16 ? [220,36,34] : [34,84,220] });
// RLE true-color type 10, 24-bit, one raw packet per row (packet header low 7 bits = count-1)
function buildRle(withFooter) {
  const w=64,h=32,depth=24;
  const parts=[Buffer.alloc(18)];
  const hdr=parts[0]; hdr[2]=10; hdr.writeUInt16LE(w,12); hdr.writeUInt16LE(h,14); hdr[16]=depth; hdr[17]=0x20;
  for (let y=0;y<h;y++){
    const row=Buffer.alloc(1+w*3); row[0]=w-1; let o=1;
    for (let x=0;x<w;x++){ const c=bandsRGBA[Math.floor(x/16)]; row[o++]=c[2]; row[o++]=c[1]; row[o++]=c[0]; }
    parts.push(row);
  }
  if (withFooter){ const f=Buffer.alloc(26); f.write('TRUEVISION-XFILE.',8,'ascii'); parts.push(f); }
  return Buffer.concat(parts);
}
const rlePlain = buildRle(false);
const rleFooter = buildRle(true);

// --- mirror of identifyTga / isTgaLike from src/tools/image/image-codecs.ts (logic copy for probing gates) ---
const tgaImageTypes = new Set([0,1,2,3,9,10,11,32,33]);
const tgaPixelDepths = new Set([8,15,16,24,32]);
function isTgaLike(bytes){
  if (bytes.length < 18) return false;
  if (bytes.length >= 30 && bytes.subarray(bytes.length-18, bytes.length-1).toString('ascii')==='TRUEVISION-XFILE.') return true;
  if (bytes[1]!==0 && bytes[1]!==1) return false;
  if (!tgaImageTypes.has(bytes[2])) return false;
  if (!tgaPixelDepths.has(bytes[16])) return false;
  const w=bytes.readUInt16LE(12), h=bytes.readUInt16LE(14);
  return w>0 && h>0 && w<=8192 && h<=8192;
}
function identifyTga(bytes){
  if (bytes.length < 30) return;
  if (bytes.subarray(bytes.length-18, bytes.length-1).toString('ascii')==='TRUEVISION-XFILE.') return 'tga (footer)';
  if (bytes[1]!==0 || bytes[2]!==2) return;
  const bits=bytes[16]; if (bits!==24 && bits!==32) return;
  const w=bytes.readUInt16LE(12), h=bytes.readUInt16LE(14);
  if (!w||!h||w>4096||h>4096) return;
  const pixels=18+bytes[0]+w*h*(bits/8);
  if (bytes.length===pixels || bytes.length===pixels+26) return 'tga (strict header)';
  return;
}
for (const [name,buf] of [...Object.entries(fixtures).map(([k,v])=>[k+'.tga',v]),
    ['footed-bands.tga',footed],['with-id.tga',withId],['right-origin.tga',rightOrigin],
    ['rle-plain.tga',rlePlain],['rle-footer.tga',rleFooter]]) {
  console.log(`identify ${name}: identifyTga=${identifyTga(buf) ?? 'undefined'} isTgaLike=${isTgaLike(buf)} len=${buf.length}`);
}

async function px(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y*info.width+x)*info.channels;
  return [...data.subarray(o,o+4)];
}
async function samples(label, buffer, points) {
  const meta = await sharp(buffer).metadata();
  console.log(`${label} meta`, JSON.stringify({format:meta.format,width:meta.width,height:meta.height,channels:meta.channels,hasAlpha:meta.hasAlpha,hasProfile:meta.hasProfile,space:meta.space,samplingFactor:meta.samplingFactor,progressive:meta.progressive}));
  for (const [x,y] of points) console.log(`  ${label} (${x},${y})`, await px(buffer,x,y));
}
function jpegMarkers(buf) {
  const out=[]; let i=2;
  while(i+4<=buf.length){ if(buf[i]!==0xff){i++;continue;} const m=buf[i+1]; const len=buf.readUInt16BE(i+2);
    if(m===0xc0||m===0xc1||m===0xc2){ const prec=buf[i+4]; const h=buf.readUInt16BE(i+5); const w=buf.readUInt16BE(i+7); const comps=buf[i+9]; const samp=[]; for(let c=0;c<comps;c++){samp.push(`id${buf[i+10+c*3]}=0x${buf[i+11+c*3].toString(16).padStart(2,'0')}`);} out.push(`SOF${m-0xc0} ${w}x${h} prec${prec} comps${comps} sampling=${samp.join(',')}`); }
    if(m===0xda) break; i+=2+len; }
  return out.join('; ')||'(none)';
}

const wasmPath = fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url));
await initializeImageMagick(new Uint8Array(await readFile(wasmPath)));
console.log('magick x86 init OK');

function mirrorRead(bytes, label) {
  const settings = new MagickReadSettings({ format: MagickFormat.Tga, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  const p0 = images[0];
  console.log(`${label} PING len=${images.length} ${p0.width}x${p0.height} depth=${p0.depth} colorSpace=${p0.colorSpace} profiles=${JSON.stringify(p0.profileNames)} hasAlpha=${p0.hasAlpha}`);
  images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b)=>b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile));
      console.log(`${label} ICC->sRGB transform applied`);
    } else if (image.colorSpace !== ColorSpace.sRGB) { image.colorSpace = ColorSpace.sRGB; console.log(`${label} colorSpace set sRGB`); }
    image.resetPage(); image.strip(); image.depth = 8;
    console.log(`${label} READ ${image.width}x${image.height} depth=${image.depth} hasAlpha=${image.hasAlpha} profiles=${JSON.stringify(image.profileNames)}`);
  }
  return images;
}
function writeFmt(images, fmt) { let out; images[0].write(fmt, (b)=>{out=Uint8Array.from(b);}); return Buffer.from(out); }

async function runCase(name, bytes, { points, label }) {
  console.log(`\n=== ${name} ===`);
  let images;
  try { images = mirrorRead(new Uint8Array(bytes), name); }
  catch(e){ console.log(` ${name} READ ERROR: ${e.message}`); return null; }
  const png = writeFmt(images, MagickFormat.Png);
  await writeFile(scratchDir + `decoded-${name}.png`, png);
  console.log(` decoded PNG bytes ${png.length}`);
  await samples(`${name} decodedPNG`, png, points);
  images.dispose();

  images = mirrorRead(new Uint8Array(bytes), name+'-jpg92');
  { const im=images[0]; im.backgroundColor = MagickColors.White; im.alpha(AlphaAction.Remove); im.quality = 92; }
  const jpg = writeFmt(images, MagickFormat.Jpeg);
  await writeFile(scratchDir + `out-${name}.jpg`, jpg);
  console.log(` JPG92 bytes ${jpg.length} SOI=${jpg[0].toString(16)}${jpg[1].toString(16)} markers: ${jpegMarkers(jpg)}`);
  await samples(`${name} JPG92`, jpg, points);
  images.dispose();
  return jpg;
}

const bandPoints = [[8,16],[24,16],[40,16],[56,16],[8,4],[56,28]];
const jpg32 = await runCase('bands', fixtures['bands'], { points: bandPoints, label:'bands' });
await runCase('bands24', fixtures['bands24'], { points: bandPoints, label:'bands24' });
const halfPoints = [[32,8],[32,24],[4,8],[60,24]];
await runCase('halves-bottom', fixtures['halves-bottom'], { points: halfPoints, label:'hb' });
await runCase('halves-top', fixtures['halves-top'], { points: halfPoints, label:'ht' });
await runCase('footed', footed, { points: bandPoints, label:'footed' });
await runCase('with-id', withId, { points: bandPoints, label:'withid' });
await runCase('right-origin', rightOrigin, { points: [[8,8],[24,8]], label:'ro' });
await runCase('rle-footer', rleFooter, { points: bandPoints, label:'rlefooter' });
await runCase('rle-plain', rlePlain, { points: bandPoints, label:'rleplain' }); // decoder-only: worker gate would refuse (no footer)

// quality 75 + width-32 resize on 32-bit bands
{
  console.log('\n=== bands variants ===');
  let images = mirrorRead(new Uint8Array(fixtures['bands']), 'bands-q75');
  { const im=images[0]; im.backgroundColor = MagickColors.White; im.alpha(AlphaAction.Remove); im.quality = 75; }
  const jpg75 = writeFmt(images, MagickFormat.Jpeg);
  console.log(` JPG75 bytes ${jpg75.length}`);
  await samples('bands JPG75', jpg75, [[8,16],[24,16],[40,16],[56,16]]);
  images.dispose();

  images = mirrorRead(new Uint8Array(fixtures['bands']), 'bands-w32');
  { const im=images[0]; const scale=Math.min(32/im.width, Infinity); const tw=Math.max(1,Math.round(im.width*scale)), th=Math.max(1,Math.round(im.height*scale));
    im.resize(new MagickGeometry(tw,th), FilterType.Lanczos); im.resetPage();
    im.backgroundColor = MagickColors.White; im.alpha(AlphaAction.Remove); im.quality = 92; console.log(`  resize -> ${tw}x${th}`); }
  const jpgW = writeFmt(images, MagickFormat.Jpeg);
  console.log(` JPG92-w32 bytes ${jpgW.length} markers: ${jpegMarkers(jpgW)}`);
  await samples('bands JPG92-w32', jpgW, [[4,8],[12,8],[20,8],[28,8]]);
  images.dispose();

  images = mirrorRead(new Uint8Array(fixtures['halves-bottom']), 'halves-bottom-w32');
  { const im=images[0]; const scale=32/im.width; const tw=Math.max(1,Math.round(im.width*scale)), th=Math.max(1,Math.round(im.height*scale));
    im.resize(new MagickGeometry(tw,th), FilterType.Lanczos); im.resetPage();
    im.backgroundColor = MagickColors.White; im.alpha(AlphaAction.Remove); im.quality = 92; console.log(`  resize -> ${tw}x${th}`); }
  const jpgH = writeFmt(images, MagickFormat.Jpeg);
  console.log(` halves-bottom JPG92-w32 bytes ${jpgH.length}`);
  await samples('halves-bottom JPG92-w32', jpgH, [[16,4],[16,12]]);
  images.dispose();
}

console.log('\nexpected semi blend over white (a=128/255):', [36,180,90].map(c=>Math.round(c*128/255 + 255*(127/255))));
console.log('done');
