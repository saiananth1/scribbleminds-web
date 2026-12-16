import {chromium} from 'playwright';
import {PDFDocument} from 'pdf-lib';
const browser=await chromium.launch();
try{
const page=await browser.newPage({viewport:{width:1440,height:850}});
const pdf=await PDFDocument.create();pdf.addPage().drawText('Project notes',{x:45,y:780,size:21});
for(const tool of ['edit-pdf','bmi-calculator','json-formatter','pdf-converter','png-to-jpg']){
 await page.goto('http://127.0.0.1:4472/app/'+tool+'/');
 await page.waitForTimeout(350);
 if(tool==='png-to-jpg'){await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/red-and-transparent.png'); await page.locator('[data-run]').click();await page.locator('.result-image').waitFor()}
 else if(tool.includes('pdf'))await page.locator('input[type=file]').first().setInputFiles({name:'Project notes.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.save())});
 else {if(tool==='json-formatter')await page.locator('textarea').first().fill('{"city":"Hyderabad","values":[1,2,3]}');if(await page.locator('[data-wb-run]').isVisible())await page.locator('[data-wb-run]').click()}
 await page.waitForTimeout(650);
 await page.screenshot({path:'.scratch/'+tool+'-ui.png'});
 for(const width of [1440,390,320]){await page.setViewportSize({width,height:850});console.log(tool,width,await page.evaluate(()=>[document.documentElement.scrollWidth,document.querySelector('.wb-shell')?.dataset.wbStage,document.querySelector('.preview-toolbar')?.offsetHeight]))}
 await page.setViewportSize({width:1440,height:850})
}
}finally{await browser.close()}
