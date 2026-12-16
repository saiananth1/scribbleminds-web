import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for gif->webp:
// identify: 'GIF89a'/'GIF87a' -> 'gif'.
// readImages(bytes,'gif'): animated=true (from gif/webp), MagickReadSettings{format:Gif,
//   frameCount:undefined}; ping -> validateFrames(animated) -> read -> validateFrames ->
//   coalesce() if >1 -> per image autoOrient(); icc? transform to sRGB : !=sRGB set sRGB;
//   resetPage(); strip(); depth=8.
// validateFrames: len==0 invalid; >48 frames dimensions; checkDimensions per frame +
//   canvas (4096/side, 12.5MP); animated canvasW*canvasH*frames > 12,000,000 -> dimensions.
// convert(images,'webp',fields): if len===1 OR to not in {gif,webp}: still branch
//   resizeConversion(images[0]); encode(images[0]) -> prepareOutput(webp) on images[0] only.
//   ELSE (multi-frame to webp): for EACH image resizeConversion(image) + prepareOutput(image),
//   then images.write(WebP, verifyOutput) as a collection.
// prepareOutput(webp): image.quality = quality ?? 100; setDefine(WebP,'lossless', quality===undefined);
//   setDefine(WebP,'method',3). So blank=lossless per frame, typed (incl 100)=lossy per frame at that quality.
// verifyOutput: identify(bytes)==='webp' (RIFF/WEBP).
// resizeConversion: fit-inside Lanczos using first?? per-image width/height, scale=min ratios.
// Equivalence limits: Node uses repo x86 magick.wasm bytes; sharp only creates probe-only
//   differing-delay GIF and decodes/measures outputs, never converts. Browser byte-equality
//   is asserted (or not) by tests/gif-to-webp-landing.spec.ts, not proven here.

const here = fileURLToPath(new URL('./', import.meta.url));
const fxDir = fileURLToPath(new URL('../../tests/fixtures/examples/gif-to-webp/', import.meta.url));
await mkdir(fxDir, { recursive: true });
const W = 64, H = 32;
function pxFrom(data, info, x, y) { const o = (y * info.width + x) * info.channels; return [...data.subarray(o, o + 4)]; }

// --- Load published starting fixtures (copied from gif-to-avif)
const staticGif = await readFile(fxDir + 'static.gif');
const animatedGif = await readFile(fxDir + 'animated.gif');
console.log('static.gif bytes', staticGif.length, staticGif.subarray(0,6).toString('ascii'), JSON.stringify(await sharp(staticGif).metadata()));
console.log('animated.gif bytes', animatedGif.length, animatedGif.subarray(0,6).toString('ascii'), JSON.stringify(await sharp(animatedGif).metadata()));

// --- GIF byte parse: NETSCAPE loop + GCE delays/disposal (simple block walk)
function parseGif(buf, label) {
  console.log(label, 'header', buf.subarray(0,6).toString('ascii'), 'logical', buf.readUInt16LE(6), 'x', buf.readUInt16LE(8), 'packed', buf[10].toString(16));
  let i = 13;
  const gctSize = buf[10] & 0x80 ? 3 * (2 ** ((buf[10] & 7) + 1)) : 0;
  i += gctSize;
  let frame = 0;
  while (i < buf.length) {
    const b = buf[i];
    if (b === 0x21) { // extension
      const tag = buf[i+1];
      if (tag === 0xF9) { // GCE: blocksize 4
        const delayCs = buf.readUInt16LE(i+4);
        const packed = buf[i+3];
        console.log(label, `GCE before frame ${frame}: delayCs=${delayCs} packed=0x${packed.toString(16)} disposal=${(packed>>2)&7} transparentFlag=${packed&1} transIndex=${buf[i+7]}`);
        i += 8;
      } else if (tag === 0xFF) { // app ext
        const sz = buf[i+2];
        const app = buf.subarray(i+3, i+3+sz).toString('ascii');
        let j = i+3+sz; let first = true; let data=[];
        while (buf[j] !== 0) { if(first && app.startsWith('NETSCAPE')) data.push(buf.readUInt16LE(j+2)); first=false; j += 1+buf[j]; }
        console.log(label, `APP ext '${app}' sub=${data} (NETSCAPE loop count if present)`);
        i = j+1;
      } else {
        // comment/plaintext: skip sub-blocks
        let j = i+2;
        // plaintext has fixed 12-byte header block first
        while (j < buf.length && buf[j] !== 0) { j += 1+buf[j]; }
        i = j+1;
      }
    } else if (b === 0x2C) { // image descriptor
      const fw = buf.readUInt16LE(i+5), fh = buf.readUInt16LE(i+7);
      const packed = buf[i+9];
      console.log(label, `frame ${frame} descriptor at ${i}: ${fw}x${fh} packed=0x${packed.toString(16)}`);
      i += 10;
      if (packed & 0x80) i += 3 * (2 ** ((packed & 7) + 1));
      i += 1; // LZW min code
      while (i < buf.length && buf[i] !== 0) { i += 1+buf[i]; }
      i += 1; frame++;
    } else if (b === 0x3B) { console.log(label, 'trailer at', i); break; }
    else { console.log(label, 'unknown byte', b.toString(16), 'at', i); break; }
  }
}
parseGif(staticGif, 'STATIC GIF');
parseGif(animatedGif, 'ANIM GIF');

// --- Probe-only differing-delay/loop GIF (same pixels, delays 120/240ms, loop 3) to test per-frame timing carry generally
function staticRaw() {
  const raw = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    if (x < 32) { raw[o]=220; raw[o+1]=36; raw[o+2]=34; raw[o+3]=255; }
    else if (y < 16) { raw[o]=0; raw[o+1]=0; raw[o+2]=0; raw[o+3]=0; }
    else { raw[o]=32; raw[o+1]=120; raw[o+2]=208; raw[o+3]=255; }
  }
  return raw;
}
const animRaw2 = Buffer.concat([staticRaw(), (()=>{ const r=Buffer.alloc(W*H*4); for(let k=0;k<W*H;k++){const o=k*4;r[o]=36;r[o+1]=180;r[o+2]=90;r[o+3]=255;} return r; })()]);
let diffGif = null;
try {
  diffGif = await sharp(animRaw2, { raw: { width: W, height: H*2, channels: 4, pageHeight: H } }).gif({ delay: [120, 240], loop: 3 }).toBuffer();
  await writeFile(here + 'animated-diffdelay.gif', diffGif);
  console.log('DIFFDELAY probe-only gif bytes', diffGif.length, JSON.stringify(await sharp(diffGif).metadata()));
  parseGif(diffGif, 'DIFFDELAY GIF');
} catch(e) { console.log('diffdelay gif creation failed', String(e)); }

// --- WebP RIFF parse
function u24le(buf, o){ return buf[o] | (buf[o+1]<<8) | (buf[o+2]<<16); }
function parseChunks(buf, start, end, depth=0) {
  const out=[];
  let i=start;
  while (i+8 <= end) {
    const type = buf.subarray(i,i+4).toString('ascii');
    const size = buf.readUInt32LE(i+4);
    const payload = i+8;
    out.push({type, size, offset:i, payload});
    i = payload + size + (size % 2);
  }
  return out;
}
function parseWebP(buf, label) {
  const riff = buf.subarray(0,4).toString('ascii'), webp = buf.subarray(8,12).toString('ascii');
  console.log(label, `bytes=${buf.length} riff=${riff}/${webp} riffSizeField=${buf.readUInt32LE(4)}`);
  const chunks = parseChunks(buf, 12, buf.length);
  for (const c of chunks) {
    let extra='';
    if (c.type==='VP8X') {
      const flags = buf[c.payload];
      const cw = u24le(buf,c.payload+4)+1, ch = u24le(buf,c.payload+7)+1;
      extra = `flags=0x${flags.toString(16)} bits anim=${(flags>>1)&1} alpha=${(flags>>4)&1} icc=${(flags>>5)&1} exif=${(flags>>3)&1} xmp=${(flags>>2)&1} canvas=${cw}x${ch} rawHex=${[...buf.subarray(c.payload,c.payload+c.size)].map(b=>b.toString(16).padStart(2,'0')).join(' ')}`;
      // note flag bit positions per spec diagram Rsv I L E X A R : byte MSB..LSB order in file is that byte; log raw
    } else if (c.type==='ANIM') {
      const bg = [...buf.subarray(c.payload,c.payload+4)];
      const loop = buf.readUInt16LE(c.payload+4);
      extra = `bgBytes(BGRA)=${bg} loopCount=${loop} (0=infinite)`;
    } else if (c.type==='ANMF') {
      const fx=u24le(buf,c.payload)*2, fy=u24le(buf,c.payload+3)*2, fw=u24le(buf,c.payload+6)+1, fh=u24le(buf,c.payload+9)+1, dur=u24le(buf,c.payload+12);
      const flagByte = buf[c.payload+15];
      const blend = (flagByte>>1)&1, dispose=(flagByte)&1;
      extra = `frameX2=${fx} frameY2=${fy} w=${fw} h=${fh} durationMs=${dur} flagByte=0x${flagByte.toString(16)} blendBit=${blend} disposeBit=${dispose} headerHex=${[...buf.subarray(c.payload,c.payload+16)].map(b=>b.toString(16).padStart(2,'0')).join(' ')}`;
      // subchunks
      const subs = parseChunks(buf, c.payload+16, c.payload+c.size);
      extra += ` subchunks=[${subs.map(s=>`${s.type}(${s.size})`).join(',')}]`;
    } else if (c.type==='VP8 ' || c.type==='VP8L' || c.type==='ALPH') {
      extra = `firstBytes=${[...buf.subarray(c.payload, Math.min(c.payload+8,c.payload+c.size))].map(b=>b.toString(16).padStart(2,'0')).join(' ')}`;
    }
    console.log(`  ${label} chunk ${c.type} size=${c.size} @${c.offset} ${extra}`);
  }
  return chunks;
}
async function describeWebP(buf, label, srcGif) {
  parseWebP(buf, label);
  let meta; try { meta = await sharp(buf).metadata(); } catch(e){ console.log(label,'sharp meta FAILED', String(e)); return; }
  console.log(label, 'sharp meta', JSON.stringify(meta));
  const pages = meta.pages || 1;
  // per-page pixels
  for (let p=0;p<pages;p++) {
    try {
      const d = await sharp(buf, { page: p }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      console.log(`${label} page${p} rawInfo`, JSON.stringify(d.info));
      for (const [x,y] of [[8,16],[40,8],[48,24],[0,0],[63,31],[56,8]]) {
        if (x < d.info.width && y < d.info.height) console.log(`${label} page${p} pixel ${x},${y}`, pxFrom(d.data, d.info, x, y));
      }
      if (srcGif) {
        try {
          const sMeta = await sharp(srcGif).metadata();
          if (p < sMeta.pages) {
            const s = await sharp(srcGif, { page: p }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
            if (s.info.width===d.info.width && s.info.height===d.info.height) {
              let maxRgb=0,sum=0,n=0,maxA=0; const seen=new Set();
              for (let i2=0;i2<d.data.length;i2+=4){
                seen.add(`${d.data[i2]},${d.data[i2+1]},${d.data[i2+2]},${d.data[i2+3]}`);
                const dA=Math.abs(d.data[i2+3]-s.data[i2+3]); if(dA>maxA)maxA=dA;
                if (s.data[i2+3]===255){ for(let ch=0;ch<3;ch++){const dd=Math.abs(d.data[i2+ch]-s.data[i2+ch]); if(dd>maxRgb)maxRgb=dd; sum+=dd; n++;} }
              }
              console.log(`${label} page${p} deviation vs src gif page${p}: opaqueRGB max=${maxRgb} mean=${n?(sum/n).toFixed(3):'n/a'} alphaMax=${maxA} uniqueRGBA=${seen.size} uniques=${[...seen].slice(0,10).join(' | ')}`);
            } else console.log(`${label} page${p} dims differ from src page, skip deviation`);
          }
        } catch(e){ console.log(label,'src compare failed',String(e)); }
      }
    } catch(e){ console.log(`${label} page${p} decode FAILED`, String(e)); }
  }
  // rescaled-variant pixel probes handled by caller if needed
  return meta;
}

// --- Magick mirror
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('initializeImageMagick(x86) OK');
const maxDimension=4096, maxPixels=12_500_000, maxFrames=48, maxAnimationPixels=12_000_000;
function checkDimensions(w,h){ if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w>maxDimension||h>maxDimension||w*h>maxPixels) throw new Error('dimensions'); }
function validateMirror(images, animated, label){
  if(!images.length) throw new Error('invalid');
  if(images.length>maxFrames) throw new Error('dimensions');
  let cw=0,ch=0;
  for(const image of images){ const {width,height,page}=image; checkDimensions(width,height); cw=Math.max(cw,page.width,width+Math.max(0,page.x)); ch=Math.max(ch,page.height,height+Math.max(0,page.y)); }
  checkDimensions(cw,ch);
  if(animated && cw*ch*images.length>maxAnimationPixels) throw new Error('dimensions');
  console.log(label,'validate OK frames',images.length,'canvas',cw,'x',ch,'animPx',animated?cw*ch*images.length:'n/a');
}
function imgInfo(im, label){
  let extra='';
  try { extra += ` delay=${im.delay}`; } catch(e){ extra+=` delayErr=${e}`; }
  try { extra += ` ticksPerSecond=${im.ticksPerSecond}`; } catch(e){}
  try { extra += ` iterations=${im.iterations}`; } catch(e){}
  try { extra += ` scene=${im.scene}`; } catch(e){}
  console.log(label, `${im.width}x${im.height}`, 'page', JSON.stringify(im.page), 'depth', im.depth, 'hasAlpha', im.hasAlpha, 'colorSpace', String(im.colorSpace), 'profiles', im.profileNames, extra);
}
function readMirror(bytes, label){
  const settings = new MagickReadSettings({ format: MagickFormat.Gif, frameCount: undefined });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  console.log(label,'ping len',images.length);
  for(let i=0;i<images.length;i++) imgInfo(images[i], `${label} ping[${i}]`);
  validateMirror(images,true,label+' ping');
  images.read(bytes, settings);
  console.log(label,'read len',images.length);
  for(let i=0;i<images.length;i++) imgInfo(images[i], `${label} read[${i}]`);
  validateMirror(images,true,label+' read');
  if(images.length>1){ images.coalesce(); console.log(label,'after coalesce len',images.length); for(let i=0;i<images.length;i++) imgInfo(images[i], `${label} coalesced[${i}]`); }
  for(const image of images){
    image.autoOrient();
    if(image.profileNames.includes('icc')) console.log(label,'icc present');
    else if(image.colorSpace!==ColorSpace.sRGB){ console.log(label,'set sRGB from',String(image.colorSpace)); image.colorSpace=ColorSpace.sRGB; }
    image.resetPage(); image.strip(); image.depth=8;
  }
  for(let i=0;i<images.length;i++) imgInfo(images[i], `${label} postproc[${i}]`);
  return images;
}
function resizeMirror(image, widthField, heightField, label){
  if(widthField===undefined && heightField===undefined) return;
  const scale=Math.min(widthField===undefined?Infinity:widthField/image.width, heightField===undefined?Infinity:heightField/image.height);
  const tw=Math.max(1,Math.round(image.width*scale)), th=Math.max(1,Math.round(image.height*scale));
  console.log(label,`resize ${image.width}x${image.height} -> ${tw}x${th} (scale ${scale})`);
  if(!(tw===image.width && th===image.height)){ image.resize(new MagickGeometry(tw,th), FilterType.Lanczos); image.resetPage(); }
}
function prepareMirror(image, quality, label){
  image.quality = quality ?? 100;
  image.settings.setDefine(MagickFormat.WebP, 'lossless', quality===undefined);
  image.settings.setDefine(MagickFormat.WebP, 'method', 3);
  console.log(label,`prepareOutput webp: qualityField=${quality} -> image.quality=${image.quality} lossless=${quality===undefined} method=3`);
}
function convertMirror(images, label, {widthField, heightField, quality}={}){
  // EXACT convert() branch for to='webp'
  if(images.length===1 || false){ // (to!=='gif'&&to!=='webp') is false for webp
    resizeMirror(images[0], widthField, heightField, label+' still');
    prepareMirror(images[0], quality, label+' still');
    let out; images[0].write(MagickFormat.WebP, b=>{out=Uint8Array.from(b);});
    console.log(label,'STILL branch bytes',out.length);
    return out;
  }
  console.log(label,`ANIMATED branch: len=${images.length} >1 and to=webp -> per-frame resize+prepare, collection write`);
  for(const image of images){ resizeMirror(image, widthField, heightField, label); prepareMirror(image, quality, label); }
  let out; images.write(MagickFormat.WebP, b=>{out=Uint8Array.from(b);});
  console.log(label,'ANIMATED branch bytes',out.length, 'riff', Buffer.from(out.subarray(0,4)).toString('ascii'), Buffer.from(out.subarray(8,12)).toString('ascii'));
  return out;
}
async function runCase(srcBytes, srcLabel, caseLabel, opts, outFile, publishName) {
  console.log(`\n=== CASE ${caseLabel} (src=${srcLabel} opts=${JSON.stringify(opts)}) ===`);
  const images = readMirror(new Uint8Array(srcBytes), caseLabel);
  const out = convertMirror(images, caseLabel, opts);
  await writeFile(here+outFile, out);
  if (publishName) await writeFile(fxDir+publishName, out);
  await describeWebP(Buffer.from(out), caseLabel, srcBytes);
  images.dispose();
  return out;
}

// Cases
await runCase(staticGif, 'static.gif', 'STATIC blank', {}, 'static-blank.webp', 'static.webp');
await runCase(staticGif, 'static.gif', 'STATIC q75', {quality:75}, 'static-q75.webp', null);
await runCase(staticGif, 'static.gif', 'STATIC q100typed', {quality:100}, 'static-q100.webp', null);
await runCase(staticGif, 'static.gif', 'STATIC w32 blank', {widthField:32}, 'static-w32.webp', null);
await runCase(animatedGif, 'animated.gif', 'ANIM blank', {}, 'animated-blank.webp', 'animated.webp');
await runCase(animatedGif, 'animated.gif', 'ANIM q75', {quality:75}, 'animated-q75.webp', null);
await runCase(animatedGif, 'animated.gif', 'ANIM q100typed', {quality:100}, 'animated-q100.webp', null);
await runCase(animatedGif, 'animated.gif', 'ANIM w32 blank', {widthField:32}, 'animated-w32.webp', null);
if (diffGif) {
  await runCase(diffGif, 'animated-diffdelay.gif(probe-only)', 'DIFFDELAY blank', {}, 'diffdelay-blank.webp', null);
  await runCase(diffGif, 'animated-diffdelay.gif(probe-only)', 'DIFFDELAY q75', {quality:75}, 'diffdelay-q75.webp', null);
}
// refusal probe
{
  const bad = new Uint8Array(Buffer.from('not a gif'));
  const isGif = Buffer.from(bad.subarray(0,6)).toString('ascii');
  console.log('\nbad bytes identify prefix', isGif, '-> not gif (worker invalid)');
  try {
    const s=new MagickReadSettings({format:MagickFormat.Gif, frameCount:undefined});
    const ims=MagickImageCollection.create(); ims.ping(bad,s); ims.read(bad,s); console.log('bad unexpectedly read len',ims.length); ims.dispose();
  } catch(e){ console.log('bad Magick read threw:', String(e).slice(0,200)); }
}
console.log('done');
