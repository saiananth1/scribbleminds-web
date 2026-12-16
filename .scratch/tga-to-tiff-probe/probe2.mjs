import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { initializeImageMagick, MagickFormat, MagickImageCollection, MagickReadSettings, CompressionMethod } from '@imagemagick/magick-wasm';
const wasm = new Uint8Array(await readFile(fileURLToPath(new URL('../../node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm', import.meta.url))));
await initializeImageMagick(wasm);
function build({id='', descriptor=0x20, pixel}) {
  const idb = Buffer.from(id,'ascii'); const h=Buffer.alloc(18);
  h[0]=idb.length; h[1]=0; h[2]=2; h.writeUInt16LE(4,12); h.writeUInt16LE(2,14); h[16]=24; h[17]=descriptor;
  const d=Buffer.alloc(24); let o=0;
  const top=(descriptor&0x20)!==0;
  for(let sy=0;sy<2;sy++){ const y=top?sy:1-sy; for(let x=0;x<4;x++){ const p=pixel(x,y); d[o++]=p[2]; d[o++]=p[1]; d[o++]=p[0]; } }
  return Buffer.concat([h,idb,d]);
}
const pix=(x,y)=> x===0&&y===0?[255,0,0] : x===3&&y===1?[11,22,33] : [70,80,90];
async function conv(label, bytes){
  const s=new MagickReadSettings({format:MagickFormat.Tga, frameCount:1});
  const imgs=MagickImageCollection.create();
  try{ imgs.ping(new Uint8Array(bytes),s); console.log(label,'ping',imgs[0].width,imgs[0].height);
    imgs.read(new Uint8Array(bytes),s); imgs[0].settings.compression=CompressionMethod.Zip;
    let out; imgs[0].write(MagickFormat.Tiff,b=>{out=Uint8Array.from(b);});
    const r=await sharp(Buffer.from(out)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    const at=(x,y)=>{const o=(y*4+x)*4; return [...r.data.subarray(o,o+4)];};
    console.log(label,'len',bytes.length,'(0,0)',at(0,0),'(3,1)',at(3,1),'(1,0)',at(1,0),'(0,1)',at(0,1));
  }catch(e){ console.log(label,'ERR',e.message?.slice(0,160)); } finally{ imgs.dispose(); }
}
await conv('idLen0 ', build({id:'',pixel:pix}));
await conv('idLen3 ', build({id:'ABC',pixel:pix}));
await conv('idLen7 ', build({id:'corners',pixel:pix}));
// Magick-written TGA with a tga id define? try writing PNG-decoded image as TGA then set id via attribute? Just write TGA from bands and inspect header byte0
{
  const bands = await readFile(fileURLToPath(new URL('../../tests/fixtures/examples/tga-to-tiff/bands-top.tga', import.meta.url)));
  const s=new MagickReadSettings({format:MagickFormat.Tga, frameCount:1});
  const imgs=MagickImageCollection.create(); imgs.read(new Uint8Array(bands),s);
  let out; imgs[0].write(MagickFormat.Tga,b=>{out=Uint8Array.from(b);});
  console.log('magick-written TGA len',out.length,'byte0',out[0],'byte1',out[1],'byte2',out[2],'depth',out[16],'descriptor',out[17].toString(16));
  imgs.dispose();
}
console.log('done');
