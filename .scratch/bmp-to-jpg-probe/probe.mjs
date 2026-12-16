import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType, MagickColors, AlphaAction } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Hand-built BMP (bottom-up, positive height). bands: x 0-15 red opaque, 16-31 blue opaque,
// 32-47 green semi (alpha128), 48-63 fully transparent (0,0,0,0). For 24-bit alpha byte omitted.
const W = 64, H = 32;
const bandsRGBA = [[220,36,34,255],[34,84,220,255],[36,180,90,128],[0,0,0,0]];

function buildBmp(bpp, variant) {
  // variant: 'info24' | 'info32rgb' | 'v4-32bitfields'
  const isV4 = variant === 'v4-32bitfields';
  const headerSize = isV4 ? 108 : 40;
  const dataOffset = 14 + headerSize;
  const bytesPerPixel = bpp / 8;
  const rowBytesUnpadded = W * bytesPerPixel;
  const rowBytes = Math.ceil(rowBytesUnpadded / 4) * 4;
  const pixelBytes = rowBytes * H;
  const fileSize = dataOffset + pixelBytes;
  const buf = Buffer.alloc(fileSize, 0);
  buf.write('BM', 0, 'ascii');
  buf.writeUInt32LE(fileSize, 2);
  buf.writeUInt32LE(dataOffset, 10);
  buf.writeUInt32LE(headerSize, 14);
  buf.writeInt32LE(W, 18);
  buf.writeInt32LE(H, 22); // positive = bottom-up
  buf.writeUInt16LE(1, 26); // planes
  buf.writeUInt16LE(bpp, 28);
  buf.writeUInt32LE(isV4 ? 3 : 0, 30); // BI_BITFIELDS=3 for V4, BI_RGB=0 otherwise
  buf.writeUInt32LE(pixelBytes, 34);
  buf.writeInt32LE(2835, 38); buf.writeInt32LE(2835, 42);
  if (isV4) {
    // masks at offsets 54..69 in file (14+40)
    buf.writeUInt32LE(0x00ff0000, 54); // red mask (byte order in file after header fields)
    buf.writeUInt32LE(0x0000ff00, 58); // green
    buf.writeUInt32LE(0x000000ff, 62); // blue
    buf.writeUInt32LE(0xff000000, 66); // alpha mask
    buf.writeUInt32LE(0x206e6957, 70); // bV4CSType 'Win ' (0x206e6957 little-endian chars W i n space) - sRGB-ish
  }
  // pixels bottom-up: file row 0 = image bottom (y=H-1)
  for (let fileRow = 0; fileRow < H; fileRow++) {
    const y = H - 1 - fileRow;
    let off = dataOffset + fileRow * rowBytes;
    for (let x = 0; x < W; x++) {
      const [r,g,b,a] = bandsRGBA[Math.floor(x/16)];
      if (bpp === 24) { buf[off++]=b; buf[off++]=g; buf[off++]=r; }
      else { buf[off++]=b; buf[off++]=g; buf[off++]=r; buf[off++]=a; }
    }
  }
  return buf;
}

const fixtures = {
  'info24': buildBmp(24, 'info24'),
  'info32rgb': buildBmp(32, 'info32rgb'),
  'v4-32bitfields': buildBmp(32, 'v4-32bitfields'),
};
for (const [k,v] of Object.entries(fixtures)) {
  await writeFile(fileURLToPath(new URL(`./bands-${k}.bmp`, import.meta.url)), v);
  console.log(`fixture ${k}: ${v.length} bytes, magic=${v.subarray(0,2).toString()}, bpp=${v.readUInt16LE(28)} compression=${v.readUInt32LE(30)} headerSize=${v.readUInt32LE(14)} dataOffset=${v.readUInt32LE(10)}`);
}

async function px(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y*info.width+x)*info.channels;
  return [...data.subarray(o,o+4)];
}
async function samples(label, buffer, points) {
  const meta = await sharp(buffer).metadata();
  console.log(`${label} meta`, JSON.stringify({format:meta.format,width:meta.width,height:meta.height,channels:meta.channels,hasAlpha:meta.hasAlpha,hasProfile:meta.hasProfile,space:meta.space,samplingFactor:meta.samplingFactor,progressive:meta.progressive,olap:meta.olap}));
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
  const settings = new MagickReadSettings({ format: MagickFormat.Bmp, frameCount: 1 });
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

const interior = [[8,16],[24,16],[40,16],[56,16]];
const more = [[8,4],[24,28],[40,4],[56,28],[15,16],[16,16],[47,16],[48,16],[4,8],[60,12]];

for (const [name, bytes] of Object.entries(fixtures)) {
  console.log(`\n=== ${name} ===`);
  // PNG intermediate (no prepare) to see decoded pixels as mirror produces them
  let images = mirrorRead(new Uint8Array(bytes), name);
  const png = writeFmt(images, MagickFormat.Png);
  await writeFile(fileURLToPath(new URL(`./decoded-${name}.png`, import.meta.url)), png);
  console.log(` decoded PNG bytes ${png.length}`);
  await samples(`${name} decodedPNG`, png, [...interior, ...more]);
  images.dispose();

  // JPG default (quality undefined -> 92 in prepareOutput), white bg + alpha remove
  images = mirrorRead(new Uint8Array(bytes), name+'-jpg92');
  { const im=images[0]; im.backgroundColor = MagickColors.White; im.alpha(AlphaAction.Remove); im.quality = 92; }
  const jpg = writeFmt(images, MagickFormat.Jpeg);
  await writeFile(fileURLToPath(new URL(`./out-${name}-jpg92.jpg`, import.meta.url)), jpg);
  console.log(` JPG92 bytes ${jpg.length} markers: ${jpegMarkers(jpg)}`);
  await samples(`${name} JPG92`, jpg, [...interior, ...more]);
  images.dispose();

  // JPG quality 75 explicit
  images = mirrorRead(new Uint8Array(bytes), name+'-jpg75');
  { const im=images[0]; im.backgroundColor = MagickColors.White; im.alpha(AlphaAction.Remove); im.quality = 75; }
  const jpg75 = writeFmt(images, MagickFormat.Jpeg);
  console.log(` JPG75 bytes ${jpg75.length}`);
  await samples(`${name} JPG75`, jpg75, interior);
  images.dispose();

  // Resized width 32 default quality
  images = mirrorRead(new Uint8Array(bytes), name+'-w32');
  { const im=images[0]; const scale=Math.min(32/im.width, Infinity); const tw=Math.max(1,Math.round(im.width*scale)), th=Math.max(1,Math.round(im.height*scale));
    im.resize(new MagickGeometry(tw,th), FilterType.Lanczos); im.resetPage();
    im.backgroundColor = MagickColors.White; im.alpha(AlphaAction.Remove); im.quality = 92; console.log(`  resize -> ${tw}x${th}`); }
  const jpgW = writeFmt(images, MagickFormat.Jpeg);
  console.log(` JPG92-w32 bytes ${jpgW.length} markers: ${jpegMarkers(jpgW)}`);
  await samples(`${name} JPG92-w32`, jpgW, [[4,8],[12,8],[20,8],[28,8]]);
  images.dispose();
}

// Expected flatten math for semi green over white: alpha 128/255
console.log('\nexpected semi blend over white (a=128/255):', [36,180,90].map(c=>Math.round(c*128/255 + 255*(127/255))));
console.log('expected semi blend if a=128/256-ish:', [36,180,90].map(c=>Math.round(c*0.5 + 255*0.5)));

// Wide cap probe: try several widths (4097 + controls) with zero-filled pixel data
for (const [W2,H2] of [[4096,4],[4097,4],[4097,1],[4000,4],[4097,32]]) {
  const row=Math.ceil(W2*3/4)*4, dataOff=54, size=dataOff+row*H2;
  const buf=Buffer.alloc(size,0); buf.write('BM',0); buf.writeUInt32LE(size,2); buf.writeUInt32LE(dataOff,10); buf.writeUInt32LE(40,14);
  buf.writeInt32LE(W2,18); buf.writeInt32LE(H2,22); buf.writeUInt16LE(1,26); buf.writeUInt16LE(24,28); buf.writeUInt32LE(row*H2,34);
  buf.writeInt32LE(2835,38); buf.writeInt32LE(2835,42);
  const settings=new MagickReadSettings({format:MagickFormat.Bmp,frameCount:1});
  const images=MagickImageCollection.create();
  try { images.ping(new Uint8Array(buf),settings);
    console.log(`wide ${W2}x${H2}: ping ${images[0].width}x${images[0].height} >4096=${images[0].width>4096} bytes=${buf.length} row=${row}`);
  } catch(e){ console.log(`wide ${W2}x${H2}: PING ERROR ${e.message} bytes=${buf.length} row=${row}`); }
  images.dispose();
}
console.log('done');
