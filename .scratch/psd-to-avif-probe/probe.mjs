// Probe: psd-to-avif via code-equivalent path (mirrors image-codecs.ts).
// identify(): bytes>=26, ascii(0,4)==='8BPS', BE u16@4==1, BE u16@22==8, BE u16@24==3
//   (DataView.getUint16 without littleEndian arg = big-endian) => 'psd'.
// variantError(): any '8BPS' start => 'psdVariant'; else expected/filename .psd => 'psdVariant'.
// readImages(from='psd'): animated=false (only gif/webp animated) => MagickReadSettings
//   {format:Psd, frameCount:1}; ping; validateFrames (1..4096/side, <=12.5MP, count<=48);
//   read; validateFrames; per image autoOrient(); icc? transform to sRGB profile :
//   colorSpace!==sRGB ? set sRGB; resetPage(); strip(); depth=8.
// convert() single/to!=gif/webp branch: resizeConversion fit-inside Lanczos on images[0];
//   encode -> prepareOutput(avif): image.quality = quality ?? 85 ONLY (no white flatten,
//   no alpha remove, no speed/lossless define — unlike jpg/webp branches in same function).
//   write(Avif) + verifyOutput identify(bytes)==='avif' (ftyp brand).
// Worker: ResourceLimits width/height=4096, listLength=49, area=12.5M, disk=0, mem 176MiB.
// Fixture: repo tests/fixtures/image-tools/layers.psd (908 B, 48x24, 4 channels, 8-bit RGB).
//   Copied verbatim to tests/fixtures/examples/psd-to-avif/layers.psd below; never served.
// Equivalence: Node x86 magick.wasm (browser variant) via initializeImageMagick(Uint8Array).
//   sharp only decodes/measures in Node. Browser agreement asserted in the Playwright spec.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, ResourceLimits, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';

const log = (...a) => console.log(...a);
const srgbSrc = await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8');
const srgbProfile = srgbSrc.match(/"([^"]+)"/)[1];
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
try { ResourceLimits.width = 4096n; ResourceLimits.height = 4096n; ResourceLimits.listLength = 49n; ResourceLimits.area = 12500000n; ResourceLimits.disk = 0n; ResourceLimits.memory = 176n * 1024n * 1024n; ResourceLimits.maxMemoryRequest = 100n * 1024n * 1024n; } catch (e) { log('limits fail', e.message); }
log('initializeImageMagick(x86 browser variant) OK');

function identifyPsd(bytes) {
  if (bytes.length < 12) return undefined; // identify() early guard
  if (bytes.length < 26) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
  if (ascii(0, 4) === '8BPS' && view.getUint16(4) === 1 && view.getUint16(22) === 8 && view.getUint16(24) === 3) return 'psd';
  return undefined;
}
function variantPsd(bytes, filename, expected='psd') {
  if (bytes.length >= 4) {
    const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
    if (ascii(0, 4) === '8BPS') return 'psdVariant';
  }
  if (expected === 'psd' || (filename !== undefined && /\.psd$/i.test(filename))) return 'psdVariant';
  return undefined;
}
function header(bytes, label) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o, s) => String.fromCharCode(...bytes.subarray(o, o + s));
  log(`${label} header: sig=${ascii(0,4)} (${[...bytes.subarray(0,4)].join(',')}) version=${view.getUint16(4)} channels=${view.getUint16(12)} height=${view.getUint32(14)} width=${view.getUint32(18)} depth=${view.getUint16(22)} colorMode=${view.getUint16(24)}`);
  log(`${label} sections BE u32: colorModeDataLen@26=${view.getUint32(26)} imageResourcesLen@30=${view.getUint32(30)} layerMaskLen@34=${view.getUint32(34)}`);
  // Layer/mask section starts at 26+4+colorLen +4+resLen = 34 (both lengths 0 here).
  // Its u32 length is @34, then LayerInfo u32 length @38, then s16 layer count @42.
  const signed = view.getInt16(42);
  log(`${label} layerInfoLen@38=${view.getUint32(38)} signedLayerCount@42=${signed} |count|=${Math.abs(signed)} negative=>firstExtraChannelIsCompositeTransparency=${signed<0}`);
  // first layer record @44: rect (top,left,bottom,right s32 BE), channelCount u16, then (id s16,len u32) x n
  log(`${label} layer0 rect top=${view.getInt32(44)} left=${view.getInt32(48)} bottom=${view.getInt32(52)} right=${view.getInt32(56)} channelCount=${view.getUint16(60)}`);
  for (let c=0;c<view.getUint16(60);c++) log(`${label} layer0 channel${c} id=${view.getInt16(62+c*6)} dataLen=${view.getUint32(64+c*6)}`);
  log(`${label} layer0 blendSig@afterChannels=${ascii(62+view.getUint16(60)*6,4)}`);
  log(`${label} identifyPsd=${identifyPsd(bytes)} variantPsd(name=x.psd)=${variantPsd(bytes,'x.psd')}`);
}
function describeImg(img, i) {
  let page={}; try{page={w:img.page.width,h:img.page.height,x:img.page.x,y:img.page.y};}catch{}
  log(`  img[${i}] ${img.width}x${img.height} depth=${img.depth} alpha=${String(img.alpha)} hasAlpha=${img.hasAlpha} colorSpace=${String(img.colorSpace)} profiles=${JSON.stringify(img.profileNames)} page=${JSON.stringify(page)} label=${img.label} filename=${img.filename} format=${img.format}`);
}
function normalize(images, label) {
  for (const image of images) {
    const before=`${image.width}x${image.height} cs=${String(image.colorSpace)} profiles=${image.profileNames} alpha=${String(image.alpha)}`;
    image.autoOrient();
    if (image.width!==Number(before.split('x')[0]) || image.height!==Number(before.split('x')[0].split(' ')[0])) {}
    log(`${label} autoOrient: ${before} -> ${image.width}x${image.height}`);
    if (image.profileNames.includes('icc')) {
      const profile = Uint8Array.from(atob(srgbProfile), (b) => b.charCodeAt(0));
      image.transformColorSpace(new ColorProfile(profile)); log(`${label} icc present -> transformColorSpace(sRGB)`);
    } else if (image.colorSpace !== ColorSpace.sRGB) { log(`${label} colorSpace ${String(image.colorSpace)} -> set sRGB`); image.colorSpace = ColorSpace.sRGB; }
    else log(`${label} already sRGB, no icc`);
    image.resetPage(); image.strip(); image.depth = 8;
  }
}
function validateMirror(images, label) {
  if (!images.length) throw new Error('invalid');
  if (images.length > 48) throw new Error('dimensions');
  let cw=0,ch=0;
  for (const image of images) {
    const {width,height,page}=image;
    if (width<1||height<1||width>4096||height>4096||width*height>12500000) throw new Error('dimensions');
    cw=Math.max(cw,page.width,width+Math.max(0,page.x)); ch=Math.max(ch,page.height,height+Math.max(0,page.y));
  }
  if (cw<1||ch<1||cw>4096||ch>4096||cw*ch>12500000) throw new Error('dimensions');
  log(`${label} validateFrames canvas=${cw}x${ch} count=${images.length} OK`);
}
function readToolPath(bytes, label, {frameCount=1}={}) {
  const settings = frameCount === null ? new MagickReadSettings({ format: MagickFormat.Psd }) : new MagickReadSettings({ format: MagickFormat.Psd, frameCount });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings);
  log(`${label} ping (frameCount=${frameCount}) count=${images.length}`);
  images.forEach((img,i)=>describeImg(img,i));
  validateMirror(images, label+' ping');
  images.read(bytes, settings);
  log(`${label} read (frameCount=${frameCount}) count=${images.length}`);
  images.forEach((img,i)=>describeImg(img,i));
  validateMirror(images, label+' read');
  return images;
}
function pngOf(image){ let out; image.write(MagickFormat.Png,(b)=>{out=Uint8Array.from(b);}); return out; }
async function pixelsOf(buf, label, points) {
  const raw = await sharp(buf).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const p=(x,y)=>{const o=(y*raw.info.width+x)*raw.info.channels; return [...raw.data.subarray(o,o+4)];};
  for (const [x,y] of points) log(`${label} pixel (${x},${y}) = [${p(x,y)}]`);
  return {raw,p,info:raw.info};
}
function convertMirror(images, label, {width, height, quality}={}) {
  const image = images[0];
  if (width!==undefined||height!==undefined) {
    const scale=Math.min(width===undefined?Infinity:width/image.width, height===undefined?Infinity:height/image.height);
    const tw=Math.max(1,Math.round(image.width*scale)), th=Math.max(1,Math.round(image.height*scale));
    if (tw!==image.width||th!==image.height){ image.resize(new MagickGeometry(tw,th),FilterType.Lanczos); image.resetPage(); }
    log(`${label} resized to ${tw}x${th}`);
  }
  image.quality = quality ?? 85;
  log(`${label} prepareOutput(avif): quality=${image.quality} (no alpha remove / no white bg / no speed-lossless define in code)`);
  let out; image.write(MagickFormat.Avif,(b)=>{out=Uint8Array.from(b);});
  // verifyOutput mirror
  const ascii=(o,s)=>Buffer.from(out.subarray(o,o+s)).toString('ascii');
  log(`${label} AVIF brand@8=${ascii(8,4)} ftyp=${ascii(4,4)} bytes=${out.length}`);
  return out;
}
async function describeAvif(out,label,points){
  const meta=await sharp(out).metadata();
  log(`${label} sharp meta format=${meta.format} mediaType=${meta.mediaType} ${meta.width}x${meta.height} hasAlpha=${meta.hasAlpha} channels=${meta.channels} space=${meta.space} depth=${meta.depth}`);
  const r=await pixelsOf(out,label,points);
  return r;
}

// ---------- fixture provenance ----------
const srcPath = fileURLToPath(new URL('../../tests/fixtures/image-tools/layers.psd', import.meta.url));
const bytesBuf = await readFile(srcPath);
const bytes = new Uint8Array(bytesBuf);
log('fixture layers.psd bytes', bytes.length);
header(bytes,'fixture');
// copy verbatim to allowed test-asset dir
await mkdir(fileURLToPath(new URL('../../tests/fixtures/examples/psd-to-avif', import.meta.url)), {recursive:true});
await writeFile(fileURLToPath(new URL('../../tests/fixtures/examples/psd-to-avif/layers.psd', import.meta.url)), bytesBuf);
log('copied verbatim to tests/fixtures/examples/psd-to-avif/layers.psd');

// ---------- TOOL PATH: frameCount 1 (coded) ----------
{
  const images = readToolPath(bytes,'TOOL');
  normalize(images,'TOOL');
  log('TOOL after normalize:'); images.forEach((i,idx)=>describeImg(i,idx));
  const png = pngOf(images[0]);
  await writeFile(fileURLToPath(new URL('./layers-decoded.png', import.meta.url)), png);
  const dec = await pixelsOf(png,'TOOL-decoded-viaPNG',[[8,12],[24,12],[40,12],[0,0],[47,23],[23,12],[24,12]]);
  const avif = convertMirror(images,'TOOL-default85');
  await writeFile(fileURLToPath(new URL('./layers.avif', import.meta.url)), avif);
  await describeAvif(avif,'TOOL-default85',[[8,12],[24,12],[40,12],[0,0],[47,23],[23,12]]);
  // full-image deviation vs decoded (same dims, alpha-aware)
  {
    const srcRaw = dec.raw; // ensureAlpha raw from PNG transport
    const dst = await sharp(avif).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    let maxRgb=0,maxA=0,sum=0,n=0,sumA=0,na=0;
    if (dst.info.width===srcRaw.info.width && dst.info.height===srcRaw.info.height) {
      for(let y=0;y<srcRaw.info.height;y++)for(let x=0;x<srcRaw.info.width;x++){
        const so=(y*srcRaw.info.width+x)*srcRaw.info.channels, go=(y*dst.info.width+x)*dst.info.channels;
        for(let c=0;c<3;c++){const d=Math.abs(srcRaw.data[so+c]-dst.data[go+c]); maxRgb=Math.max(maxRgb,d); sum+=d; n++;}
        const da=Math.abs(srcRaw.data[so+3]-dst.data[go+3]); maxA=Math.max(maxA,da); sumA+=da; na++;
      }
      log(`TOOL-default85 deviation vs PSD-decoded: maxRGB=${maxRgb} meanRGB=${(sum/n).toFixed(3)} maxAlpha=${maxA} meanAlpha=${(sumA/na).toFixed(3)}`);
    }
  }
  images.dispose();
}
// ---------- UNPINNED read: how layers surface without frameCount:1 ----------
{
  try {
    const images = readToolPath(bytes,'UNPINNED',{frameCount:null});
    log(`UNPINNED count=${images.length} (coded path pins 1, so this is diagnostic only)`);
    for (let i=0;i<images.length;i++){
      const png=pngOf(images[i]);
      await pixelsOf(png,`UNPINNED-img${i}-viaPNG`,[[8,12],[40,12]]);
    }
    images.dispose();
  } catch(e){ log('UNPINNED threw:', String(e?.message??e).slice(0,300)); }
}
// ---------- width 24 fit ----------
{
  const images=readToolPath(bytes,'W24'); normalize(images,'W24');
  const avif=convertMirror(images,'W24-default85',{width:24});
  await writeFile(fileURLToPath(new URL('./layers-w24.avif', import.meta.url)), avif);
  await describeAvif(avif,'W24-default85',[[4,6],[23,6],[12,6]]);
  images.dispose();
}
// ---------- quality 100 / 50 ----------
for (const q of [100,50]) {
  const images=readToolPath(bytes,`Q${q}`); normalize(images,`Q${q}`);
  const avif=convertMirror(images,`Q${q}`,{quality:q});
  await writeFile(fileURLToPath(new URL(`./layers-q${q}.avif`, import.meta.url)), avif);
  await describeAvif(avif,`Q${q}`,[[8,12],[40,12]]);
  images.dispose();
}
// ---------- header gates ----------
{
  const patched=(fn)=>{ const c=Buffer.from(bytesBuf); fn(new DataView(c.buffer,c.byteOffset,c.byteLength)); return new Uint8Array(c); };
  const cases=[
    ['depth16', patched(v=>v.setUint16(22,16))],
    ['version2-PSB', patched(v=>v.setUint16(4,2))],
    ['cmyk-mode4', patched(v=>v.setUint16(24,4))],
    ['text', new Uint8Array(Buffer.from('not a psd at all'))],
  ];
  for (const [name,b] of cases) log(`GATE ${name}: identifyPsd=${identifyPsd(b)} variantPsd(x.psd)=${variantPsd(b,'x.psd')} len=${b.length}`);
  // width 4097 under worker limits at ping (worker throws MagickError limit -> dimensions; validateFrames also)
  const wide=patched(v=>v.setUint32(18,4097));
  log(`GATE width4097: identifyPsd=${identifyPsd(wide)}`);
  try{
    const settings=new MagickReadSettings({format:MagickFormat.Psd,frameCount:1});
    const im=MagickImageCollection.create(); im.ping(wide,settings);
    log(`GATE width4097 ping unexpectedly count=${im.length} first=${im[0]?.width}x${im[0]?.height}`);
    try{ validateMirror(im,'width4097'); log('GATE width4097 validateMirror passed unexpectedly'); }catch(e){ log('GATE width4097 validateMirror threw:', String(e?.message??e)); }
    im.dispose();
  }catch(e){ log('GATE width4097 ping threw:', String(e?.message??e).slice(0,400)); const rel=e.relatedErrors?e.relatedErrors.map(x=>String(x.message)).join(' | '):''; if(rel) log('  related:',rel.slice(0,400)); }
}
log('done');
