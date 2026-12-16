import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType, ColorProfile } from '@imagemagick/magick-wasm';
const srgbProfile = (await readFile(fileURLToPath(new URL('../../src/tools/image/srgb-profile.ts', import.meta.url)), 'utf8')).match(/"([^"]+)"/)[1];

// Mirror of src/tools/image/image-codecs.ts for heic->gif:
// isoFormat: brands avis/hevc/hevx/msf1 -> throw 'sequence'; avif brand -> avif; heic/heix/heim/heis/hevm/hevs -> heic
// readImages: ping/read with MagickReadSettings{format:Heic, frameCount:1}; per image autoOrient(); icc? transform : non-sRGB set sRGB; resetPage(); strip(); depth=8
// convert(): single image -> resizeConversion then encode -> prepareOutput(gif) NO branch (no-op), write MagickFormat.Gif
// Equivalence: Node repo x86 magick.wasm via initializeImageMagick; sharp only measures. Browser equality asserted by Playwright test, not proven here.

const srcPath = fileURLToPath(new URL('../../tests/fixtures/image-tools/still.heic', import.meta.url));
const heic = await readFile(srcPath);
console.log('HEIC bytes', heic.length, 'ftyp@4', heic.subarray(4,8).toString('ascii'), 'major@8', heic.subarray(8,12).toString('ascii'));
{
  const end = heic.readUInt32BE(0);
  const brands = [];
  for (let o=8;o<end;o+=4) brands.push(heic.subarray(o,o+4).toString('ascii'));
  console.log('ftyp end', end, 'brands', brands);
}
console.log('sharp HEIC meta', JSON.stringify(await sharp(heic).metadata(), null, 2).slice(0,2000));
try {
  const d = await sharp(heic).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  console.log('sharp HEIC raw info', d.info);
  const px=(x,y)=>{const o=(y*d.info.width+x)*d.info.channels; return [...d.data.subarray(o,o+4)];};
  for (const [x,y] of [[0,0],[8,12],[24,12],[40,12],[47,23],[8,0],[40,0]]) console.log(`sharp HEIC pixel ${x},${y}`, px(x,y));
  // unique colours
  const seen=new Map();
  for(let i=0;i<d.info.width*d.info.height;i++){const o=i*d.info.channels; const k=[...d.data.subarray(o,o+4)].join(','); seen.set(k,(seen.get(k)||0)+1);}
  console.log('sharp HEIC unique RGBA', seen.size, [...seen.entries()].slice(0,30));
  await writeFile(fileURLToPath(new URL('./heic-decoded.png', import.meta.url)), await sharp(heic).png().toBuffer());
} catch(e){ console.log('sharp HEIC decode FAILED', e.message); }

// sequence patch checks (mirror isoFormat)
function isoBrands(bytes){
  const ascii=(o,s)=>Buffer.from(bytes.subarray(o,o+s)).toString('ascii');
  const view=new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if(bytes.length<16||ascii(4,4)!=='ftyp') return undefined;
  const end=view.getUint32(0);
  if(end<16||end>Math.min(4096,bytes.length)) return undefined;
  const brands=[ascii(8,4)];
  for(let off=16;off+4<=end;off+=4) brands.push(ascii(off,4));
  return brands;
}
for (const brand of ['hevc','hevx','msf1','avis']) {
  const seq=Buffer.from(heic); seq.write(brand,8,'ascii');
  const b=isoBrands(seq);
  console.log(`patch major=${brand} brands`, b, 'isSequence', b.some(x=>['avis','hevc','hevx','msf1'].includes(x)));
}
// also hevm/hevs are NOT in sequence list in code (they are in heic list) - note
for (const brand of ['hevm','hevs']) {
  const seq=Buffer.from(heic); seq.write(brand,8,'ascii');
  const b=isoBrands(seq);
  console.log(`patch major=${brand} brands`, b, 'isSequence', b.some(x=>['avis','hevc','hevx','msf1'].includes(x)), 'isHeicBrand', b.some(x=>['heic','heix','heim','heis','hevm','hevs'].includes(x)));
}

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
console.log('wasm x86 bytes', wasm.length);
await initializeImageMagick(wasm);
console.log('init OK');

function readMirror(bytes,label){
  const settings=new MagickReadSettings({format:MagickFormat.Heic, frameCount:1});
  const images=MagickImageCollection.create();
  images.ping(bytes,settings);
  console.log(label,'ping len',images.length,'w',images[0].width,'h',images[0].height,'depth',images[0].depth,'colorSpace',String(images[0].colorSpace),'profiles',images[0].profileNames,'hasAlpha',images[0].hasAlpha);
  images.read(bytes,settings);
  for(const image of images){
    image.autoOrient(); console.log(label,'after autoOrient',image.width,image.height);
    if(image.profileNames.includes('icc')){ console.log(label,'icc present -> transform to sRGB profile (code branch)'); const profile=Uint8Array.from(atob(srgbProfile),(b)=>b.charCodeAt(0)); image.transformColorSpace(new ColorProfile(profile)); }
    else if(image.colorSpace!==ColorSpace.sRGB){console.log(label,'set sRGB from',String(image.colorSpace)); image.colorSpace=ColorSpace.sRGB;}
    else console.log(label,'already sRGB/no icc');
    image.resetPage(); image.strip(); image.depth=8;
    console.log(label,'after strip/depth8',image.width,image.height,'depth',image.depth,'hasAlpha',image.hasAlpha);
  }
  return images;
}
function writeGif(images,label,widthField){
  const image=images[0];
  if(widthField!=null){
    const scale=Math.min(widthField/image.width, Infinity);
    const tw=Math.max(1,Math.round(image.width*scale)), th=Math.max(1,Math.round(image.height*scale));
    image.resize(new MagickGeometry(tw,th), FilterType.Lanczos); image.resetPage();
    console.log(label,'resized to',tw,th);
  }
  let out; image.write(MagickFormat.Gif, b=>{out=Uint8Array.from(b);});
  return out;
}
function pxFrom(data,info,x,y){const o=(y*info.width+x)*info.channels; return [...data.subarray(o,o+4)];}
async function describe(bytes,label,points){
  console.log(label,'bytes',bytes.length,'header',Buffer.from(bytes.subarray(0,6)).toString('ascii'),'hex0-13',[...bytes.subarray(0,13)].map(b=>b.toString(16).padStart(2,'0')).join(' '));
  const bv=Buffer.from(bytes); console.log(label,'LSD dims',bv.readUInt16LE(6),bv.readUInt16LE(8),'packed@10',bytes[10].toString(2).padStart(8,'0'),'0x'+bytes[10].toString(16),'GCT entries',((bytes[10]>>7)&1)?2**((bytes[10]&7)+1):0);
  console.log(label,'sharp meta',JSON.stringify(await sharp(bytes).metadata()));
  const d=await sharp(bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  console.log(label,'raw info',JSON.stringify(d.info));
  for(const [x,y] of points) if(x<d.info.width&&y<d.info.height) console.log(`${label} pixel ${x},${y}`,pxFrom(d.data,d.info,x,y));
  const seen=new Map();
  for(let i=0;i<d.info.width*d.info.height;i++){const o=i*d.info.channels; const k=[...d.data.subarray(o,o+4)].join(','); seen.set(k,(seen.get(k)||0)+1);}
  console.log(label,'unique RGBA',seen.size,[...seen.entries()]);
  return d;
}

// mirror PNG via same readMirror but Png write (no prepareOutput branch for png either)
function writePngMirror(bytes){
  const images=readMirror(bytes,'PNG-MIRROR');
  let out; images[0].write(MagickFormat.Png, b=>{out=Uint8Array.from(b);});
  images.dispose(); return out;
}
const pngMirror = writePngMirror(new Uint8Array(heic));
await writeFile(fileURLToPath(new URL('./heic-mirror.png', import.meta.url)), pngMirror);
console.log('PNG mirror bytes', pngMirror.length);
{
  const d=await sharp(pngMirror).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  console.log('PNG mirror raw', d.info);
  for(const [x,y] of [[8,12],[40,12],[0,0],[47,23]]) console.log(`PNG mirror pixel ${x},${y}`, pxFrom(d.data,d.info,x,y));
  const seen=new Map();
  for(let i=0;i<d.info.width*d.info.height;i++){const o=i*d.info.channels; const k=[...d.data.subarray(o,o+4)].join(','); seen.set(k,(seen.get(k)||0)+1);}
  console.log('PNG mirror unique', seen.size, [...seen.entries()]);
}

{
  const images=readMirror(new Uint8Array(heic),'DEFAULT');
  const gif=writeGif(images,'DEFAULT');
  await writeFile(fileURLToPath(new URL('./still.gif', import.meta.url)), gif);
  await describe(gif,'DEFAULT GIF', [[8,12],[40,12],[0,0],[47,23],[24,12],[8,0],[40,0]]);
  // compare to PNG mirror pixel-for-pixel
  const gd=await sharp(gif).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const pd=await sharp(pngMirror).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  let maxDiff=0, diffCount=0, total=gd.info.width*gd.info.height;
  for(let i=0;i<gd.data.length;i+=gd.info.channels){
    for(let c=0;c<4;c++){const diff=Math.abs(gd.data[i+c]-pd.data[i+c]); if(diff) {diffCount++; if(diff>maxDiff)maxDiff=diff;}}
  }
  console.log('GIF vs PNGmirror channel diffs count',diffCount,'maxDiff',maxDiff,'total channels',gd.data.length);
  // positions where GIF pixel != PNG pixel (first 20)
  let shown=0;
  for(let y=0;y<gd.info.height&&shown<20;y++) for(let x=0;x<gd.info.width&&shown<20;x++){
    const g=pxFrom(gd.data,gd.info,x,y), p=pxFrom(pd.data,pd.info,x,y);
    if(g.join()!==p.join()){console.log(`DIFF ${x},${y} gif=${g} png=${p}`); shown++;}
  }
  // left/right halves: count per x column boundary in PNG
  const colCounts={};
  for(let x=0;x<pd.info.width;x++){ const p=pxFrom(pd.data,pd.info,x,12); colCounts[x]=p.join(','); }
  console.log('PNG row12 colours by x:', colCounts);
  images.dispose();
}
{
  const images=readMirror(new Uint8Array(heic),'WIDTH24');
  const gif=writeGif(images,'WIDTH24',24);
  await writeFile(fileURLToPath(new URL('./still-w24.gif', import.meta.url)), gif);
  console.log('WIDTH24 bytes',gif.length,'header',Buffer.from(gif.subarray(0,6)).toString('ascii'),'packed',gif[10].toString(16));
  console.log('WIDTH24 meta',JSON.stringify(await sharp(gif).metadata()));
  const d=await sharp(gif).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  for(const [x,y] of [[4,6],[20,6]]) console.log(`WIDTH24 pixel ${x},${y}`,pxFrom(d.data,d.info,x,y));
  images.dispose();
}
// phone-size huge? skip full GIF (would be large); measure quickly maybe dimensions only via ping? But spec says probe mirror - try phone GIF count in separate? Do it but catch.
try{
  const phone=await readFile(fileURLToPath(new URL('../../tests/fixtures/image-tools/phone-size.heic', import.meta.url)));
  console.log('PHONE bytes',phone.length,'major',phone.subarray(8,12).toString('ascii'));
  const images=readMirror(new Uint8Array(phone),'PHONE');
  const gif=writeGif(images,'PHONE');
  console.log('PHONE GIF bytes',gif.length,'header',Buffer.from(gif.subarray(0,6)).toString('ascii'),'packed@10','0x'+gif[10].toString(16),'GCT entries',((gif[10]>>7)&1)?2**((gif[10]&7)+1):0);
  console.log('PHONE GIF meta',JSON.stringify(await sharp(gif).metadata()));
  await writeFile(fileURLToPath(new URL('./phone-size.gif', import.meta.url)), gif);
  images.dispose();
}catch(e){console.log('PHONE probe FAILED',e.message, e.stack?.slice(0,500));}
console.log('done');
