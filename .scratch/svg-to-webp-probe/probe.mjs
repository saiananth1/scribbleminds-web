import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, MagickGeometry, FilterType } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// Probe for svg-to-webp. Shipped path is NOT Magick SVG decode:
// process-image.ts rasterizeSvg(): DOCTYPE/ENTITY refuse before parse; DOMParser root must be
// svg in SVG namespace, no parsererror; per-side length(): missing or /^\d+(\.\d+)?%$/ -> that
// side's viewBox[2]/[3]; else /^\d+(\.\d+)?(px)?$/ -> parseFloat; else undefined.
// width=Math.round(length ??0) etc; zero -> invalid; >4096/side or >12_500_000 -> dimensions.
// Caps BEFORE drawing. Then root width/height+style set to computed px, SMIL animate* / set
// removed, serialized SVG loaded as Image (image context, scripts disabled), drawImage to
// canvas at computed w,h, canvas.toBlob PNG. Worker then reads that PNG (from rewritten to png),
// frameCount 1, autoOrient, ICC->sRGB or set sRGB, resetPage, strip, depth 8.
// WebP branch in image-codecs.ts prepareOutput: quality = typed ?? 100;
//   setDefine(WebP,'lossless', quality===undefined); setDefine(WebP,'method',3).
// So BLANK quality is the only lossless (VP8L) case; ANY typed quality (even 100) is lossy VP8.
// resizeConversion: typed Width/Height fit-inside Lanczos AFTER raster (not re-render vector).
// Equivalence limits: browser canvas (premultiplied) vs librsvg/sharp here: opaque/transparent
// flat pixels must match exactly; semi-transparent green can differ by a step in canvas;
// text glyphs font-dependent (presence only). Browser canvas is authoritative in the spec.

const MAX_DIM = 4096, MAX_PX = 12_500_000;
function mirrorSize(attrs) {
  const viewBox = attrs.viewBox?.trim().split(/[\s,]+/).map(Number);
  const length = (name, idx) => {
    const value = attrs[name]?.trim();
    if (!value || /^\d+(?:\.\d+)?%$/.test(value)) return viewBox?.[idx];
    return /^\d+(?:\.\d+)?(?:px)?$/.test(value) ? parseFloat(value) : undefined;
  };
  const width = Math.round(length('width', 2) ?? 0);
  const height = Math.round(length('height', 3) ?? 0);
  if (!width || !height || width < 0 || height < 0) return { error: 'invalid', viewBox };
  if (width > MAX_DIM || height > MAX_DIM || width * height > MAX_PX) return { error: 'dimensions', viewBox, width, height };
  return { width, height, viewBox };
}
function rootAttrs(svg) {
  const m = svg.match(/<svg\b([^>]*)>/);
  const attrs = {};
  for (const a of (m?.[1] ?? '').matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) attrs[a[1]] = a[2];
  return attrs;
}
function rewriteSize(svg, w, h) {
  return svg.replace(/<svg\b([^>]*)>/, (all, inner) => `<svg${inner.replace(/\swidth\s*=\s*"[^"]*"/,'').replace(/\sheight\s*=\s*"[^"]*"/,'')} width="${w}" height="${h}">`);
}
function hasRemoteAssets(xml) {
  const scrubbed = xml.replace(/<!--[\s\S]*?-->/g,'').replace(/\sxmlns(?::[\w-]+)?\s*=\s*("[^"]*"|'[^']*')/g,'');
  return /https?:\/\//i.test(scrubbed) || /\bhref\s*=\s*("|')(?!data:|#)/i.test(scrubbed) || /url\(\s*("|')?(?!data:|#)/i.test(scrubbed) || /@import\b/i.test(scrubbed);
}
const fx = (n) => fileURLToPath(new URL(`../../tests/fixtures/examples/svg-to-webp/${n}`, import.meta.url));
const bandsBody = `<rect x="0" y="0" width="16" height="32" fill="rgb(220,36,34)"/><rect x="16" y="0" width="16" height="32" fill="rgb(34,84,220)"/><rect x="32" y="0" width="16" height="32" fill="rgb(36,180,90)" fill-opacity="0.5"/>`;
const vb = (attrs) => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${bandsBody}</svg>`;
const cases = [
  { label: 'bands-viewbox.svg viewBox only', svg: await readFile(fx('bands-viewbox.svg'),'utf8') },
  { label: 'bands-attrs.svg width32 height16', svg: await readFile(fx('bands-attrs.svg'),'utf8') },
  { label: 'bands-percent.svg 100%', svg: await readFile(fx('bands-percent.svg'),'utf8') },
  { label: 'width-only.svg width48 only', svg: await readFile(fx('width-only.svg'),'utf8') },
  { label: 'text.svg viewBox only', svg: await readFile(fx('text.svg'),'utf8') },
  { label: 'external.svg viewBox only https', svg: await readFile(fx('external.svg'),'utf8') },
  { label: 'variant px 48px/16px viewBox64x32', svg: vb('width="48px" height="16px" viewBox="0 0 64 32"') },
  { label: 'variant fractional 47.6/15.4', svg: vb('width="47.6" height="15.4" viewBox="0 0 64 32"') },
  { label: 'variant fractional viewBox 64.4x32.6', svg: vb('viewBox="0 0 64.4 32.6"') },
  { label: 'variant viewBox offset 10 20 64 32', svg: vb('viewBox="10 20 64 32"') },
  { label: 'variant em 3em/2em with viewBox', svg: vb('width="3em" height="2em" viewBox="0 0 64 32"') },
  { label: 'variant mm 25mm', svg: vb('width="25mm" height="10mm" viewBox="0 0 64 32"') },
  { label: 'variant no size at all', svg: vb('') },
  { label: 'variant width-only no viewBox', svg: vb('width="48"') },
  { label: 'variant percent no viewBox', svg: vb('width="100%" height="100%"') },
  { label: 'variant zero width', svg: vb('width="0" height="16" viewBox="0 0 64 32"') },
  { label: 'variant oversize 4097', svg: vb('width="4097" height="4" viewBox="0 0 4097 4"') },
  { label: 'variant 4096x4096 attrs (MP cap)', svg: vb('width="4096" height="4096" viewBox="0 0 64 32"') },
  { label: 'variant percent width only + viewBox', svg: vb('width="100%" viewBox="0 0 64 32"') },
];
console.log('=== DIMS TABLE ===');
for (const c of cases) {
  const attrs = rootAttrs(c.svg); const r = mirrorSize(attrs); c.attrs=attrs; c.size=r;
  console.log(`${c.label} bytes=${Buffer.byteLength(c.svg)} attrs=${JSON.stringify(attrs)} remote=${hasRemoteAssets(c.svg)} -> ${r.error?`REFUSED (${r.error})`:`${r.width}x${r.height}`}`);
}
// refusal mirrors
for (const [label, xml] of [
  ['bad-bytes','not an svg'],
  ['doctype','<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"></svg>'],
  ['entity','<!ENTITY x "y"><svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"></svg>'],
  ['malformed','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><rect'],
  ['non-svg-root','<?xml version="1.0"?><note/>'],
]) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) console.log(`refusal ${label}: DOCTYPE/ENTITY -> invalid before parse`);
  else if (!/<svg[\s>]/.test(xml) || !xml.includes('xmlns="http://www.w3.org/2000/svg"')) console.log(`refusal ${label}: root not svg/ns (or parsererror for malformed) -> invalid`);
  else console.log(`refusal ${label}: parsererror path -> invalid`);
}

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick x86 OK', wasm.length);

function magickWebp(pngBytes, {typedWidth, typedHeight, quality}={}) {
  const bytes = new Uint8Array(pngBytes);
  const settings = new MagickReadSettings({ format: MagickFormat.Png, frameCount: 1 });
  const images = MagickImageCollection.create();
  images.ping(bytes, settings); images.read(bytes, settings);
  for (const image of images) {
    image.autoOrient();
    if (image.profileNames.includes('icc')) { const p=Uint8Array.from(atob(srgbProfile),(b)=>b.charCodeAt(0)); image.transformColorSpace(new ColorProfile(p)); }
    else if (image.colorSpace !== ColorSpace.sRGB) image.colorSpace = ColorSpace.sRGB;
    image.resetPage(); image.strip(); image.depth = 8;
  }
  const image = images[0];
  const srcW=image.width, srcH=image.height;
  if (typedWidth!==undefined || typedHeight!==undefined) {
    const scale=Math.min(typedWidth===undefined?Infinity:typedWidth/image.width, typedHeight===undefined?Infinity:typedHeight/image.height);
    const tw=Math.max(1,Math.round(image.width*scale)), th=Math.max(1,Math.round(image.height*scale));
    if (tw!==image.width||th!==image.height){ image.resize(new MagickGeometry(tw,th),FilterType.Lanczos); image.resetPage(); }
  }
  // exact prepareOutput webp branch
  image.quality = quality ?? 100;
  image.settings.setDefine(MagickFormat.WebP,'lossless', quality===undefined);
  image.settings.setDefine(MagickFormat.WebP,'method',3);
  let out; image.write(MagickFormat.WebP,(b)=>{out=Uint8Array.from(b);});
  images.dispose();
  return {out, srcW, srcH};
}
async function px(buffer,x,y){ const {data,info}=await sharp(buffer).ensureAlpha().raw().toBuffer({resolveWithObject:true}); const o=(y*info.width+x)*info.channels; return [...data.subarray(o,o+4)]; }
async function raw(buffer){ return sharp(buffer).ensureAlpha().raw().toBuffer({resolveWithObject:true}); }
async function dims(buffer){ const m=await sharp(buffer).metadata(); return `${m.format} ${m.width}x${m.height} hasAlpha=${m.hasAlpha}`; }
function chunk(out){ return Buffer.from(out.subarray(12,16)).toString('ascii'); }
function deviationVs(srcRaw, outRaw){
  if (srcRaw.info.width!==outRaw.info.width||srcRaw.info.height!==outRaw.info.height) return 'dims differ';
  let max=0, mean=0, n=0, maxA=0, exact=0,total=0;
  for(let y=0;y<srcRaw.info.height;y++)for(let x=0;x<srcRaw.info.width;x++){
    const o=(y*srcRaw.info.width+x)*4, s=[...srcRaw.data.subarray(o,o+4)], g=[...outRaw.data.subarray(o,o+4)];
    total++; if(s[0]===g[0]&&s[1]===g[1]&&s[2]===g[2]&&s[3]===g[3]) exact++;
    maxA=Math.max(maxA,Math.abs(s[3]-g[3]));
    if(s[3]===255){ for(let c=0;c<3;c++){const d=Math.abs(s[c]-g[c]); max=Math.max(max,d); mean+=d; n++;} }
  }
  return `opaqueRGB max=${max} mean=${(mean/Math.max(n,1)).toFixed(3)} alphaMaxAll=${maxA} exactPx=${exact}/${total}`;
}
async function darkCount(buffer){ const {data,info}=await sharp(buffer).ensureAlpha().raw().toBuffer({resolveWithObject:true}); let n=0; for(let y=2;y<30;y++)for(let x=4;x<44;x++){const o=(y*info.width+x)*info.channels; if(data[o+3]>200&&data[o]<128&&data[o+1]<128&&data[o+2]<128)n++;} return n; }

async function run(label, fixtureName, opts={}, samples=[]){
  const svg = await readFile(fx(fixtureName),'utf8');
  const {width:w,height:h}=mirrorSize(rootAttrs(svg));
  const rewritten=rewriteSize(svg,w,h);
  const raster=await sharp(Buffer.from(rewritten)).png().toBuffer();
  const rRaw=await raw(raster);
  // if resize typed, deviation vs raster not same dims; still report
  const {out}=magickWebp(raster,opts);
  await writeFile(fileURLToPath(new URL(`./${label}.webp`,import.meta.url)), out);
  const oRaw=await raw(out);
  console.log(`\n-- ${label} fixture=${fixtureName} svgBytes=${Buffer.byteLength(svg)} computed=${w}x${h} opts=${JSON.stringify(opts)}`);
  console.log(`   librsvg PNG ${raster.length}B ${await dims(raster)}`);
  console.log(`   magick WebP ${out.length}B chunk12=${chunk(out)} ${await dims(out)} deviationVsRaster=${deviationVs(rRaw,oRaw)}`);
  for(const [x,y] of samples) console.log(`   pixel ${x},${y} raster=${await px(raster,x,y)} webp=${await px(out,x,y)}`);
  return {raster,out,rRaw,oRaw,w,h};
}

await run('A-viewbox-blank','bands-viewbox.svg',{},[[8,16],[24,16],[40,16],[56,16],[15,16],[16,16]]);
await run('B-attrs-blank','bands-attrs.svg',{},[[4,8],[12,8],[20,8],[28,8]]);
await run('C-percent-blank','bands-percent.svg',{},[[8,16],[24,16],[40,16],[56,16]]);
await run('D-widthonly-blank','width-only.svg',{},[[6,16],[18,16],[30,16],[42,16],[24,2],[0,0]]);
await run('E-viewbox-w32-blank','bands-viewbox.svg',{typedWidth:32},[[4,8],[12,8],[20,8],[28,8]]);
await run('F-viewbox-q75','bands-viewbox.svg',{quality:75},[[8,16],[24,16],[40,16],[56,16],[15,16],[16,16],[0,0]]);
await run('G-viewbox-q100','bands-viewbox.svg',{quality:100},[[8,16],[24,16],[40,16],[56,16]]);
await run('H-viewbox-q1','bands-viewbox.svg',{quality:1},[[8,16],[24,16],[40,16],[56,16]]);
{
  const r=await run('I-text-blank','text.svg',{},[[2,2]]);
  console.log(`   text dark glyphs raster=${await darkCount(r.raster)} webp=${await darkCount(r.out)}`);
}
await run('J-external-blank','external.svg',{},[[8,16],[40,16],[56,16]]);
console.log('\ndone');
