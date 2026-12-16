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
 await picker.setFiles({name:'Project report with a very long name for the December planning meeting.pdf',mimeType:'application/pdf',buffer:Buffer.from(await doc.save())});
 await page.getByLabel('Watermark text').fill('Hellosdsddssdsfa');
 const mark=page.locator('[data-watermark-preview] text');
 await mark.waitFor();
 const slider = page.getByRole('slider',{name:'Watermark opacity'});
 await slider.fill('65',{timeout:4000});
 await page.screenshot({path:'.scratch/watermark-filename.png'});
 for(const width of [1536,1024,900,768,390,320]) {await page.setViewportSize({width,height:900});console.log(width,await page.locator(".preview-toolbar").evaluate(e=>[e.clientWidth,e.scrollWidth,...Array.from(e.children,x=>[x.offsetLeft,x.offsetWidth,x.offsetHeight])]))}
}finally{await browser.close()}
