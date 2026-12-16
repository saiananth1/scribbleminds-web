import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
const browser = await chromium.launch();
try {
 const page = await browser.newPage({viewport:{width:1550,height:920}});
 page.setDefaultTimeout(12000);
 page.on("console",m=>{if(m.text().startsWith("<"))console.log(m.text())}); page.on('pageerror', e=>console.error(e.message));
 const pdf=await PDFDocument.create(); pdf.addPage([612,792]);
 await page.goto('http://127.0.0.1:4472/app/watermark-pdf/');
 const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'Choose PDF',exact:true}).click()]);
 await picker.setFiles({name:'test.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.save())});
 for (const text of ['DRAFT','Hellosdsddssdsfa','W'.repeat(16),'i'.repeat(16),'W'.repeat(80)]) {
 await page.getByLabel('Watermark text').fill(text);
 const mark = page.locator('[data-watermark-preview]').first();
 await mark.waitFor();
 const result=await mark.evaluate(el=>{
 const canvas=el.closest('figure')?.querySelector('canvas,img')??document.querySelector('canvas');
 console.log(el.outerHTML.slice(0,500)); const paper=canvas.getBoundingClientRect(),box=(el.firstElementChild??el).getBoundingClientRect();
 return {frame:el.parentElement.clientWidth,unrotated:el.firstElementChild?.clientWidth,paper:paper.width,mark:box.width,overflow:Math.round(Math.max(paper.left-box.left,box.right-paper.right,paper.top-box.top,box.bottom-paper.bottom,0))};
 });
 console.log(text.length,result); if(result.overflow) process.exitCode=1;
 }
} finally {await browser.close()}
