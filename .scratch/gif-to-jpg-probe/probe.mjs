import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, MagickGeometry, FilterType, MagickColors, AlphaAction } from '@imagemagick/magick-wasm';

// Probe mirrors src/tools/image/image-codecs.ts for gif->jpg:
// identify: 'GIF89a'/'GIF87a' prefix -> 'gif'; jpg output starts FF D8 FF -> 'jpg' (verify passes).
// readImages(bytes,'gif'): animated=true => frameCount:undefined; ping->validateFrames->read->validateFrames
//   -> coalesce() if >1 -> per image autoOrient, icc? transform sRGB : !=sRGB set sRGB, resetPage, strip, depth=8.
// validateFrames: >48 frames -> dimensions; per-frame 4096/12.5MP; canvas dims; canvasW*canvasH*frames > 12,000,000 -> dimensions.
// convert(images,'jpg'): to!=='gif'&&to!=='webp' => still branch: resizeConversion(images[0],fields); encode(images[0],'jpg',quality)
//   prepareOutput jpg: backgroundColor=White; alpha(Remove); quality = quality ?? 92.
// resizeConversion: fit-inside on images[0] dims (first/coalesced frame), Lanczos, resetPage.
// Equivalence limits: Node repo x86 magick.wasm; sharp only decodes/measures. No browser byte-equality claim:
//   assert byte ranges/pixels in browser test, not exact bytes (wasm runtime may differ).

const here = fileURLToPath(new URL('./', import.meta.url));
const fxDir = fileURLToPath(new URL('../../tests/fixtures/examples/gif-to-jpg/', import.meta.url));
await mkdir(fxDir, { recursive: true });

const staticGif = new Uint8Array(await readFile(fxDir + 'static.gif'));
const animGif = new Uint8Array(await readFile(fxDir + 'animated.gif'));
console.log('static.gif', staticGif.length, Buffer.from(staticGif.subarray(0,6)).toString('ascii'), JSON.stringify(await sharp(Buffer.from(staticGif)).metadata()));
console.log('animated.gif', animGif.length, Buffer.from(animGif.subarray(0,6)).toString('ascii'), JSON.stringify(await sharp(Buffer.from(animGif)).metadata()));

function px(d,x,y){const o=(y*d.info.width+x)*d.info.channels;return [...d.data.subarray(o,o+4)];}
async function srcPixels(label,bytes){
  const meta=await sharp(Buffer.from(bytes)).metadata();
  for(let p=0;p<meta.pages;p++){
    const d=await sharp(Buffer.from(bytes),{page:p}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    console.log(label,'page',p,JSON.stringify(d.info));
    for(const [x,y] of [[8,16],[40,8],[48,24],[0,0],[63,31],[56,8]]) console.log(` ${label} p${p} (${x},${y})`,px(d,x,y));
  }
}
await srcPixels('static src',staticGif);
await srcPixels('anim src',animGif);

const wasm=new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm',import.meta.url))));
console.log('wasm x86 bytes',wasm.length);
await initializeImageMagick(wasm); console.log('init OK');

const maxDimension=4096,maxPixels=12_500_000,maxFrames=48,maxAnimationPixels=12_000_000;
function checkDims(w,h){if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w>maxDimension||h>maxDimension||w*h>maxPixels)throw new Error('dimensions');}
function validate(images,animated,label){
  if(!images.length)throw new Error('invalid');
  if(images.length>maxFrames)throw new Error('dimensions');
  let cw=0,ch=0;
  for(const im of images){checkDims(im.width,im.height);cw=Math.max(cw,im.page.width,im.width+Math.max(0,im.page.x));ch=Math.max(ch,im.page.height,im.height+Math.max(0,im.page.y));}
  checkDims(cw,ch);
  if(animated&&cw*ch*images.length>maxAnimationPixels)throw new Error('dimensions');
  console.log(label,'validate OK frames',images.length,'canvas',cw,'x',ch,'animPx',cw*ch*images.length);
}
function readMirror(bytes,label){
  const settings=new MagickReadSettings({format:MagickFormat.Gif,frameCount:undefined});
  const images=MagickImageCollection.create();
  images.ping(bytes,settings); console.log(label,'ping len',images.length);
  for(let i=0;i<images.length;i++){const im=images[i];console.log(`${label} ping[${i}]`,im.width,'x',im.height,'page',JSON.stringify(im.page),'depth',im.depth,'cs',String(im.colorSpace),'hasAlpha',im.hasAlpha,'profiles',im.profileNames);}
  validate(images,true,label+' ping');
  images.read(bytes,settings); validate(images,true,label+' read'); console.log(label,'read len',images.length);
  if(images.length>1){images.coalesce();console.log(label,'coalesced len',images.length);for(let i=0;i<images.length;i++){const im=images[i];console.log(`${label} coal[${i}]`,im.width,'x',im.height,'page',JSON.stringify(im.page),'hasAlpha',im.hasAlpha);}}
  for(const image of images){
    image.autoOrient();
    if(image.profileNames.includes('icc'))console.log(label,'icc present');
    else if(image.colorSpace!==ColorSpace.sRGB){console.log(label,'set sRGB from',String(image.colorSpace));image.colorSpace=ColorSpace.sRGB;}
    image.resetPage();image.strip();image.depth=8;
  }
  console.log(label,'post[0]',images[0].width,'x',images[0].height,'depth',images[0].depth,'hasAlpha',images[0].hasAlpha,'cs',String(images[0].colorSpace));
  return images;
}
function convertMirror(images,label,{widthField,heightField,quality}={}){
  const image=images[0];
  console.log(label,'convert: images.length',images.length,'still branch (to=jpg) -> images[0] only; resize on images[0] dims',image.width,'x',image.height);
  if(widthField!==undefined||heightField!==undefined){
    const scale=Math.min(widthField===undefined?Infinity:widthField/image.width,heightField===undefined?Infinity:heightField/image.height);
    const tw=Math.max(1,Math.round(image.width*scale)),th=Math.max(1,Math.round(image.height*scale));
    if(!(tw===image.width&&th===image.height)){image.resize(new MagickGeometry(tw,th),FilterType.Lanczos);image.resetPage();}
    console.log(label,'resized images[0] to',tw,'x',th);
  }
  // prepareOutput jpg
  image.backgroundColor=MagickColors.White;
  image.alpha(AlphaAction.Remove);
  image.quality=quality??92;
  console.log(label,'prepareOutput jpg: bg White, alpha Remove, quality',image.quality,'hasAlpha after',image.hasAlpha);
  let out; image.write(MagickFormat.Jpeg,b=>{out=Uint8Array.from(b);});
  console.log(label,'out bytes',out.length,'SOI',[...out.subarray(0,3)].map(v=>v.toString(16).padStart(2,'0')).join(' '),'identify jpg?',out[0]===0xff&&out[1]===0xd8&&out[2]===0xff);
  return out;
}
function jpegMarkers(bytes,label){
  // walk markers
  let i=2; const found=[];
  while(i<bytes.length-1){
    if(bytes[i]!==0xff){i++;continue;}
    const m=bytes[i+1];
    if(m===0xda){found.push(['SOS',bytes[i].toString(16)]);break;}
    if(m===0xd8||m===0xd9||(m>=0xd0&&m<=0xd7)){i+=2;continue;}
    const len=(bytes[i+2]<<8)|bytes[i+3];
    if(m>=0xc0&&m<=0xcf&&m!==0xc4&&m!==0xc8&&m!==0xcc){
      const prec=bytes[i+4],h=(bytes[i+5]<<8)|bytes[i+6],w=(bytes[i+7]<<8)|bytes[i+8],comps=bytes[i+9];
      const sampling=[];for(let c=0;c<comps;c++)sampling.push(bytes[i+10+c*3+1].toString(16).padStart(2,'0'));
      found.push([`SOF${m-0xc0}`,`prec=${prec} ${w}x${h} comps=${comps} sampling=${sampling.join(',')}`]);
    }
    i+=2+len;
  }
  console.log(label,'markers',JSON.stringify(found));
}
async function flattenedSource(bytes,page){
  // source RGBA composited over white: out = a*src + (1-a)*255 (binary alpha here: transparent->255)
  const d=await sharp(Buffer.from(bytes),{page}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const flat=Buffer.alloc(d.info.width*d.info.height*3);
  for(let i=0;i<d.info.width*d.info.height;i++){
    const a=d.data[i*4+3]/255;
    for(let c=0;c<3;c++)flat[i*3+c]=Math.round(d.data[i*4+c]*a+255*(1-a));
  }
  return {data:flat,info:{width:d.info.width,height:d.info.height,channels:3}};
}
async function describe(out,label,srcBytes,srcPage){
  console.log('==',label,'bytes',out.length);
  jpegMarkers(out,label);
  console.log(label,'sharp meta',JSON.stringify(await sharp(Buffer.from(out)).metadata()));
  const d=await sharp(Buffer.from(out)).raw().toBuffer({resolveWithObject:true});
  // jpg decode via sharp: no alpha; ensure values
  const dA=await sharp(Buffer.from(out)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  for(const [x,y] of [[8,16],[40,8],[48,24],[0,0],[63,31],[56,8],[56,24]]) if(x<d.info.width&&y<d.info.height)console.log(`${label} pixel (${x},${y})`,px(dA,x,y));
  const flat=await flattenedSource(srcBytes,srcPage);
  if(d.info.width===flat.info.width&&d.info.height===flat.info.height){
    let max=0,sum=0,n=0;
    for(let i=0;i<flat.data.length;i+=3){for(let c=0;c<3;c++){const dev=Math.abs(d.data[i+c]-flat.data[i+c]);if(dev>max)max=dev;sum+=dev;n++;}}
    // deviation vs frame2 green raw (opaque, same as flattened frame2 if page1)
    console.log(label,`deviation vs flattened src page${srcPage}: max ${max} mean ${(sum/n).toFixed(3)}`);
    // distance to solid green 36,180,90 at samples
    for(const [x,y] of [[8,16],[40,8],[48,24]]){const p=px(dA,x,y);const dist=Math.abs(p[0]-36)+Math.abs(p[1]-180)+Math.abs(p[2]-90);console.log(`${label} green-distance (${x},${y}) ${dist} pixel ${p.slice(0,3)}`);}
    // min green distance over all pixels
    let minG=1e9;for(let i=0;i<d.data.length;i+=3){const dist=Math.abs(d.data[i]-36)+Math.abs(d.data[i+1]-180)+Math.abs(d.data[i+2]-90);if(dist<minG)minG=dist;}
    console.log(label,'min green distance over all pixels',minG);
  }
  return dA;
}

// static default
{
  const images=readMirror(staticGif,'STATIC');
  const out=convertMirror(images,'STATIC default q92',{});
  await writeFile(here+'static-default.jpg',out); await writeFile(fxDir+'static.jpg',out);
  await describe(out,'STATIC default q92',staticGif,0);
  images.dispose();
}
// static q75, q100, w32
for(const q of [75,100]){
  const images=readMirror(staticGif,`STATIC q${q}`);
  const out=convertMirror(images,`STATIC q${q}`,{quality:q});
  await writeFile(here+`static-q${q}.jpg`,out);
  await describe(out,`STATIC q${q}`,staticGif,0);
  images.dispose();
}
{
  const images=readMirror(staticGif,'STATIC w32');
  const out=convertMirror(images,'STATIC w32',{widthField:32});
  await writeFile(here+'static-w32.jpg',out);
  console.log('STATIC w32 meta',JSON.stringify(await sharp(Buffer.from(out)).metadata()));
  const dA=await sharp(Buffer.from(out)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  for(const [x,y] of [[4,8],[20,4],[24,12],[28,4]])console.log(`STATIC w32 pixel (${x},${y})`,px(dA,x,y));
  images.dispose();
}
// animated default: frame truth
{
  const images=readMirror(animGif,'ANIMATED');
  const out=convertMirror(images,'ANIMATED default q92',{});
  await writeFile(here+'animated-default.jpg',out); await writeFile(fxDir+'animated.jpg',out);
  await describe(out,'ANIMATED vs frame1(flat)',animGif,0);
  await describe(out,'ANIMATED vs frame2(flat)',animGif,1);
  // byte compare static vs animated jpg
  const st=new Uint8Array(await readFile(fxDir+'static.jpg'));
  console.log('animated jpg equals static jpg bytes?',Buffer.from(out).equals(Buffer.from(st)),'animated len',out.length,'static len',st.length);
  images.dispose();
}
// animated w32: resize applies to images[0] (first frame) only - dims check
{
  const images=readMirror(animGif,'ANIMATED w32');
  const out=convertMirror(images,'ANIMATED w32',{widthField:32});
  await writeFile(here+'animated-w32.jpg',out);
  console.log('ANIMATED w32 meta',JSON.stringify(await sharp(Buffer.from(out)).metadata()),'bytes',out.length);
  const dA=await sharp(Buffer.from(out)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  for(const [x,y] of [[4,8],[20,4],[24,12]])console.log(`ANIMATED w32 pixel (${x},${y})`,px(dA,x,y));
  images.dispose();
}
// refusal probe
{
  const bad=new Uint8Array(Buffer.from('not a gif at all'));
  const s=Buffer.from(bad.subarray(0,6)).toString('ascii');
  console.log('identify(bad)',(s==='GIF89a'||s==='GIF87a')?'gif':'undefined -> invalid');
  try{const st=new MagickReadSettings({format:MagickFormat.Gif,frameCount:undefined});const im=MagickImageCollection.create();im.ping(bad,st);im.read(bad,st);console.log('bad unexpectedly read len',im.length);im.dispose();}catch(e){console.log('bad Magick threw:',String(e).slice(0,200));}
}
console.log('done');
