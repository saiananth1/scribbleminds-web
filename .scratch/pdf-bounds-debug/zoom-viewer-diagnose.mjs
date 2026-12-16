import {chromium} from 'playwright';
import {PDFDocument} from 'pdf-lib';
const doc=await PDFDocument.create();
for(let i=0;i<2;i++) doc.addPage([400,500]).drawText('Zoom sharpness check',{x:40,y:300,size:18});
const browser=await chromium.launch();
try{
const page=await browser.newPage({viewport:{width:1280,height:720}});page.setDefaultTimeout(8000);
await page.goto('http://127.0.0.1:4472/pdf-tools/pdf-viewer/');
const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:'Choose PDF',exact:true}).click()]);
await picker.setFiles({name:'test.pdf',mimeType:'application/pdf',buffer:Buffer.from(await doc.save())});
const canvas=page.locator('[data-sheet] canvas');
await canvas.waitFor();
for(const dir of ['in','out']){
 const button=page.getByRole('button',{name:'Zoom '+dir});
 for(let i=0;i<21;i++){
 console.log('zoom',await page.locator('[data-zoom]').textContent(),await button.boundingBox());
 if(await button.isDisabled())break;
 await button.click({timeout:4500});
 }
 await canvas.waitFor();
 console.log('size',await canvas.evaluate(n=>n.width));
}
} catch(e){console.log(e.message)} finally{await browser.close()}
