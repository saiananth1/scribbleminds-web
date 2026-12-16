import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, ColorSpace } from '@imagemagick/magick-wasm';

function crc32(buf){let t=crc32.t; if(!t){t=new Int32Array(256); for(let n=0;n<256;n++){let c=n; for(let k=0;k<8;k++) c=c&1?0xedb88320^(c>>>1):c>>>1; t[n]=c;} crc32.t=t;} let crc=-1; for(let i=0;i<buf.length;i++) crc=(crc>>>8)^t[(crc^buf[i])&0xff]; return (crc^-1)>>>0;}
function chunk(type, data){ const len=Buffer.alloc(4); len.writeUInt32BE(data.length); const td=Buffer.concat([Buffer.from(type,'ascii'),data]); const crc=Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len,td,crc]); }
function pxFrom(d,i,x,y){const o=(y*i.width+x)*i.channels; return [...d.subarray(o,o+4)];}

// True grayscale PNG (color type 0, bit depth 8), 32x16, value=(x%32)*8
{
  const w=32,h=16; const rows=[];
  for(let y=0;y<h;y++){ const row=Buffer.alloc(1+w); row[0]=0; for(let x=0;x<w;x++) row[1+x]=(x%32)*8; rows.push(row); }
  const ihdr=Buffer.alloc(13); ihdr.writeUInt32BE(w,0); ihdr.writeUInt32BE(h,4); ihdr[8]=8; ihdr[9]=0; // bitDepth 8, colorType 0 gray
  const png=Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]), chunk('IHDR',ihdr), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
  console.log('TRUE GRAY PNG bytes',png.length,'IHDR colorType',png[25], JSON.stringify(await sharp(png).metadata()));
  const d=await sharp(png).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  console.log('TRUE GRAY decoded', [0,8,31].map(x=>pxFrom(d.data,d.info,x,0)));
  await writeFile(fileURLToPath(new URL('./gray-true.png',import.meta.url)), png);
  globalThis.__grayPng = png;
}
// Palette alpha sweep: sharp palette:true on alpha sweep raw (80x16, alphas 0,1,64,127,128,192,254,255)
const aw=80, ah=16; const araw=Buffer.alloc(aw*ah*4); const alphas=[0,1,64,127,128,192,254,255]; const cols=[[200,10,10],[10,200,10],[10,10,200],[200,200,10],[200,10,200],[10,200,200],[120,60,180],[255,128,0]];
for(let y=0;y<ah;y++)for(let x=0;x<aw;x++){const band=Math.floor(x/10); const o=(y*aw+x)*4; araw[o]=cols[band][0]; araw[o+1]=cols[band][1]; araw[o+2]=cols[band][2]; araw[o+3]=alphas[band];}
let palSweep;
try{
  palSweep = await sharp(araw,{raw:{width:aw,height:ah,channels:4}}).png({palette:true, colours:256}).toBuffer();
  console.log('PALETTE SWEEP png bytes',palSweep.length, JSON.stringify(await sharp(palSweep).metadata()));
  const d=await sharp(palSweep).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  alphas.forEach((a,i)=>console.log(`PALETTE SWEEP sharp-decoded alpha-band ${i} inputAlpha ${a} colour ${cols[i]} ->`, pxFrom(d.data,d.info,i*10+5,8)));
  // dump tRNS chunk if present
  const view=new DataView(palSweep.buffer,palSweep.byteOffset,palSweep.byteLength); const ascii=(o,s)=>Buffer.from(palSweep.subarray(o,o+s)).toString('ascii');
  for(let off=8;off+12<=palSweep.length;){const len=view.getUint32(off),type=ascii(off+4,4); console.log(' chunk',type,len, type==='tRNS'?[...palSweep.subarray(off+8,off+8+len)]:''); if(type==='IDAT')break; off+=12+len;}
  await writeFile(fileURLToPath(new URL('./palette-sweep.png',import.meta.url)), palSweep);
}catch(e){console.log('palette sweep FAILED',e.message);}

// grayscale via sharp .grayscale()
try{
  const g2 = await sharp(araw,{raw:{width:aw,height:ah,channels:4}}).grayscale().png().toBuffer();
  console.log('sharp grayscale() png bytes',g2.length, JSON.stringify(await sharp(g2).metadata()), 'IHDR colorType', g2[25]);
}catch(e){console.log('grayscale() FAILED',e.message);}

const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
function mirror(bytes,label){
  const s=new MagickReadSettings({format:MagickFormat.Png, frameCount:1});
  const imgs=MagickImageCollection.create(); imgs.ping(bytes,s); imgs.read(bytes,s);
  for(const im of imgs){ im.autoOrient(); if(!im.profileNames.includes('icc') && im.colorSpace!==ColorSpace.sRGB) im.colorSpace=ColorSpace.sRGB; im.resetPage(); im.strip(); im.depth=8; console.log(label,'w/h',im.width,im.height,'hasAlpha',im.hasAlpha,'type?', String(im.type||'')); }
  let out; imgs[0].write(MagickFormat.Gif,b=>{out=Uint8Array.from(b);}); imgs.dispose(); return out;
}
async function show(gif,label,samples){
  console.log(label,'gif bytes',gif.length,Buffer.from(gif.subarray(0,6)).toString('ascii'), JSON.stringify(await sharp(gif).metadata()));
  const d=await sharp(gif).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  for(const [x,y,tag] of samples) console.log(`${label} ${tag} ->`, pxFrom(d.data,d.info,x,y));
}
if (globalThis.__grayPng){
  const gif=mirror(new Uint8Array(globalThis.__grayPng),'TRUEGRAY');
  await writeFile(fileURLToPath(new URL('./gray-true.gif',import.meta.url)), gif);
  await show(gif,'TRUEGRAY GIF',[[0,0,'x0'],[8,0,'x8'],[31,0,'x31'],[16,8,'x16y8']]);
}
if (palSweep){
  const gif=mirror(new Uint8Array(palSweep),'PALSWEEP');
  await writeFile(fileURLToPath(new URL('./palette-sweep.gif',import.meta.url)), gif);
  await show(gif,'PALSWEEP GIF', alphas.map((a,i)=>[i*10+5,8,`alpha${a}`]));
}
console.log('done2');
