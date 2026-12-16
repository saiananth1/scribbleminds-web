import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
const M = { close: 12, standard: 24, generous: 40 };
function vb(page){const c=page.getCropBox(),m=page.getMediaBox();const x=Math.max(c.x,m.x),y=Math.max(c.y,m.y);const w=Math.min(c.x+c.width,m.x+m.width)-x,h=Math.min(c.y+c.height,m.y+m.height)-y;return w>0&&h>0?{x,y,width:w,height:h}:m;}
function params(page,font,text,position,margin){
  const {x,y,width,height}=vb(page); const rot=((page.getRotation().angle%360)+360)%360;
  const sw=rot===90||rot===270?height:width, sh=rot===90||rot===270?width:height;
  const wu=font.widthOfTextAtSize(text,1);
  const size=Math.min(12, sw*0.9/wu, sh*0.15);
  const hw=font.widthOfTextAtSize(text,size)/2, fw=hw*2;
  const inset=Math.min(M[margin], sh*0.1), side=Math.min(M[margin], sw*0.1);
  const [v,h]=position.split('-');
  const rows={top:sh-inset-size,bottom:inset};
  const cols={left:side,center:sw/2-hw,right:sw-side-fw};
  const u=cols[h]??cols.center, vv=rows[v]??rows.bottom;
  const [dx,dy]={0:[u,vv],90:[width-vv,u],180:[width-u,height-vv],270:[vv,height-u]}[rot]??[u,vv];
  return {text,size,x:x+dx,y:y+dy,wu,fontWidth:fw};
}
const pdf=await PDFDocument.create(); const font=await pdf.embedFont(StandardFonts.HelveticaBold);
const reg=await pdf.embedFont(StandardFonts.Helvetica);
const page=pdf.addPage([612,792]); page.drawText('x',{font:reg,size:12,x:72,y:700});
for (const margin of ['close','standard','generous']) {
  for (const pos of ['top-left','top-center','top-right','bottom-left','bottom-center','bottom-right']) {
    console.log(margin, pos, JSON.stringify(params(page,font,'1',pos,margin)));
  }
}
console.log('two-digit bottom-right generous', JSON.stringify(params(page,font,'10','bottom-right','generous')));
console.log('six-digit bottom-center standard', JSON.stringify(params(page,font,'999999','bottom-center','standard')));
