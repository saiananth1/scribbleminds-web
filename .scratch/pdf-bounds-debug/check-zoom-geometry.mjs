import {chromium} from 'playwright';
import {PDFDocument} from 'pdf-lib';
const browser=await chromium.launch();
try {
 const page=await browser.newPage({viewport:{width:1536,height:900}});
 const doc=await PDFDocument.create();
 const paper=doc.addPage([612,792]);
 paper.drawText('Project notes',{x:40,y:735,size:21});
 for(let i=0;i<18;i++)paper.drawText('This sample document is used to verify page boundaries.',{x:40,y:685-24*i,size:13});
 await page.goto('http://127.0.0.1:4472/app/watermark-pdf/');
 const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'Choose PDF',exact:true}).click()]);
 await picker.setFiles({name:'test.pdf',mimeType:'application/pdf',buffer:Buffer.from(await doc.save())});
 await page.getByLabel('Watermark text').fill('Hellosdsddssdsfa');
 const mark=page.locator('[data-watermark-preview] text');
 await mark.waitFor();
 await page.screenshot({path:'.scratch/watermark-fit.png'});
 for(const target of [100,500,50,100]){
 await page.locator('[data-zoom-in], [data-zoom-out]').first().evaluate((el,target)=>{
 const parent=el.parentElement;const steps=[50,75,100,125,150,200,250,300,350,400,450,500];
 if(target===100)parent.querySelector('[data-zoom-fit]').click();
 else{const current=steps.indexOf(parseInt(parent.querySelector('[data-zoom-label]').textContent));const delta=steps.indexOf(target)-current;
 for(let i=0;i<Math.abs(delta);i++)parent.querySelector(delta>0?'[data-zoom-in]':'[data-zoom-out]').click();}
 },target);
 await page.waitForFunction(t=>document.querySelector('[data-zoom-label]').textContent===t+'%'&&document.querySelector('[data-watermark-preview] text'),target);
 await page.waitForTimeout(350);
 const geometry=await mark.first().evaluate(el=>{const canvas=el.closest('figure').querySelector('canvas').getBoundingClientRect(),frame=el.parentElement.getBoundingClientRect(),box=el.getBoundingClientRect();return {paper:canvas.width,frame:frame.width,dx:frame.left-canvas.left,ratio:box.width/canvas.width, count:document.querySelectorAll('[data-watermark-preview]').length}});
 console.log(target,geometry);
 if(geometry.paper!==geometry.frame||geometry.dx||geometry.count!==1)process.exitCode=1;
 }
}finally{await browser.close()}
