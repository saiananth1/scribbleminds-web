import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace, ColorProfile, CompressionMethod } from '@imagemagick/magick-wasm';
import { srgbProfile } from '../../src/tools/image/srgb-profile.ts';

// probe2: exact verifyOutput callback behaviour + opaque truecolour (type 2) PNG case.
// Mirrors encode(): prepareOutput Zip only, then image.write(Tiff, bytes=>{ if(identifyMirror(bytes)!=='tiff') throw new Error('encode'); return bytes; })
// and logs whether the callback throw propagates out of MagickWASM write().

const FIX=(n)=>fileURLToPath(new URL(`../../tests/fixtures/examples/png-to-tiff/${n}`,import.meta.url));
const OUT=(n)=>fileURLToPath(new URL(`./${n}`,import.meta.url));

function identifyMirror(bytes){
  if(bytes.length<12)return undefined;
  const ascii=(o,s)=>Buffer.from(bytes.subarray(o,o+s)).toString('ascii');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(view.getUint32(0)===0x89504e47&&view.getUint32(4)===0x0d0a1a0a){
    for(let offset=8;offset+12<=bytes.length;){const len=view.getUint32(offset);const type=ascii(offset+4,4);if(type==='acTL')throw new Error('sequence');if(type==='IDAT')return 'png';offset+=12+len;}
    return undefined;
  }
  if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return 'jpg';
  if(ascii(0,2)==='BM'&&bytes.length>54)return 'bmp';
  const le=view.getUint32(0)===0x49492a00;
  if(le||view.getUint32(0)===0x4d4d002a){
    if(ascii(8,4)==='CR\x02\x00')return 'cr2';
    const ifd=view.getUint32(4,le);
    if(ifd>bytes.length-2)return undefined;
    const count=view.getUint16(ifd,le);
    if(ifd+2+count*12>bytes.length)return undefined;
    let rgb=false;
    for(let i=ifd+2;i<ifd+2+count*12;i+=12){const tag=view.getUint16(i,le);if(tag===50706)return 'dng';if(tag===262)rgb=view.getUint16(i+8,le)===2;}
    return rgb?'tiff':undefined;
  }
  return undefined;
}
function survey(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);const le=view.getUint32(0)===0x49492a00;
  const tags={};let next=view.getUint32(4,le),pages=0;
  while(next>=8&&next+2<=bytes.length&&pages<10){const count=view.getUint16(next,le);pages++;
    for(let e=next+2;e<next+2+count*12;e+=12){const tag=view.getUint16(e,le),type=view.getUint16(e+2,le),total=view.getUint32(e+4,le);let val;
      if(type===3)val=total<=2?[view.getUint16(e+8,le),view.getUint16(e+10,le)].slice(0,total):(()=>{const at=view.getUint32(e+8,le);const a=[];for(let i=0;i<total;i++)a.push(view.getUint16(at+i*2,le));return a;})();
      else if(type===4)val=total===1?[view.getUint32(e+8,le)]:val='oth';
      else if(type===1)val=[view.getUint8(e+8)];else val=`t${type}x${total}`;
      tags[tag]=val;}
    next=view.getUint32(next+2+count*12,le);if(next===0)break;}
  return {pages,tags};
}
async function decoded(buf){const d=await sharp(buf).ensureAlpha().raw().toBuffer({resolveWithObject:true});const px=(x,y)=>{const o=(y*d.info.width+x)*d.info.channels;return[...d.data.subarray(o,o+4)];};return{info:d.info,px};}

const wasm=new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm',import.meta.url))));
await initializeImageMagick(wasm);
console.log('magick x86 OK');

function readMirror(bytes,label){
  const settings=new MagickReadSettings({format:MagickFormat.Png,frameCount:1});
  const images=MagickImageCollection.create();
  images.ping(bytes,settings);
  images.read(bytes,settings);
  for(const image of images){
    image.autoOrient();
    if(image.profileNames.includes('icc')){const p=Uint8Array.from(atob(srgbProfile),(b)=>b.charCodeAt(0));image.transformColorSpace(new ColorProfile(p));}
    else if(image.colorSpace!==ColorSpace.sRGB)image.colorSpace=ColorSpace.sRGB;
    image.resetPage();image.strip();image.depth=8;
    console.log(`${label} decoded hasAlpha=${image.hasAlpha} type=${String(image.type)} depth=${image.depth} colorSpace=${String(image.colorSpace)}`);
  }
  return images;
}
// EXACT encode mirror including verify callback that throws 'encode'
function encodeExact(image,label){
  image.settings.compression=CompressionMethod.Zip;
  let captured=null, cbResult=null, cbThrew=null;
  try{
    const ret=image.write(MagickFormat.Tiff,(bytes)=>{
      captured=Uint8Array.from(bytes);
      const id=identifyMirror(bytes);
      console.log(` ${label} callback: bytes=${bytes.length} identify=${id}`);
      if(id!=='tiff'){cbThrew='encode';throw new Error('encode');}
      cbResult='returned-ok';return bytes;
    });
    console.log(` ${label} write() RETURNED retType=${typeof ret} retLen=${ret?.length??ret?.byteLength??ret?.size??'(?)'} captured=${captured?.length} cbThrew=${cbThrew}`);
    return {ok:true,captured,ret};
  }catch(e){
    console.log(` ${label} write() THREW: ${String(e?.message??e).slice(0,200)} captured=${captured?.length} cbThrew=${cbThrew}`);
    return {ok:false,error:e,captured};
  }
}
async function compareExact(label,pngBytes,tiffBytes){
  if(!tiffBytes){console.log(`${label} no tiff bytes to compare`);return;}
  const s=survey(tiffBytes);console.log(`${label} tags=${JSON.stringify(s)}`);
  console.log(`${label} sharp meta`,JSON.stringify(await sharp(tiffBytes).metadata().then(m=>({format:m.format,width:m.width,height:m.height,pages:m.pages,hasAlpha:m.hasAlpha,space:m.space,channels:m.channels}))));
  const r=await decoded(pngBytes),t=await decoded(tiffBytes);
  let max=0,mis=0;
  if(r.info.width===t.info.width&&r.info.height===t.info.height){
    for(let y=0;y<t.info.height;y++)for(let x=0;x<t.info.width;x++){const a=r.px(x,y),b=t.px(x,y);for(let c=0;c<4;c++){const d=Math.abs(a[c]-b[c]);if(d>max)max=d;if(d)mis++;}}
  }
  console.log(`${label} exactness vs decoded PNG: dims ${t.info.width}x${t.info.height} maxAbsDiff=${max} mismatched=${mis} pixels (8,16)=[${t.px(8,16)}] (24,16)=[${t.px(24,16)}] (40,16)=[${t.px(40,16)}] (56,16)=[${t.px(56,16)}]`);
}

for(const n of ['bands.png','palette.png','gray.png']){
  const bytes=await readFile(FIX(n));
  const images=readMirror(new Uint8Array(bytes),n);
  const res=encodeExact(images[0],`exact-${n}`);
  await compareExact(`exact-${n}`,bytes,res.captured);
  if(res.ok&&res.captured)await writeFile(OUT(`exact-${n.replace('.png','')}.tiff`),res.captured);
  images.dispose();
}
// opaque truecolour RGB PNG (colour type 2), sharp-built probe-only, same 4 colours opaque
{
  const W=64,H=32;const raw=Buffer.alloc(W*H*3);
  const cols=[[220,36,34],[34,84,220],[36,180,90],[240,200,40]];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const c=cols[Math.floor(x/16)];const o=(y*W+x)*3;raw[o]=c[0];raw[o+1]=c[1];raw[o+2]=c[2];}
  const rgbPng=await sharp(raw,{raw:{width:W,height:H,channels:3}}).png().toBuffer();
  await writeFile(OUT('opaque-rgb.png'),rgbPng);
  await writeFile(FIX('opaque-rgb.png'),rgbPng); // published test fixture (184 B, type 2)
  console.log('opaque-rgb.png bytes',rgbPng.length,'bitDepth',rgbPng[24],'colorType',rgbPng[25],'chunks sig',rgbPng.subarray(0,8).toString('hex'));
  console.log(' opaque identify',identifyMirror(new Uint8Array(rgbPng)),'sharp meta',JSON.stringify(await sharp(rgbPng).metadata().then(m=>({width:m.width,height:m.height,channels:m.channels,hasAlpha:m.hasAlpha,space:m.space}))));
  const images=readMirror(new Uint8Array(rgbPng),'opaque-rgb');
  const res=encodeExact(images[0],'exact-opaque-rgb');
  await compareExact('exact-opaque-rgb',rgbPng,res.captured);
  if(res.captured)await writeFile(OUT('opaque-rgb-magick.tiff'),res.captured);
  images.dispose();
}
console.log('done probe2');
