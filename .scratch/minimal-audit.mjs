import { chromium } from 'playwright';
import fs from 'node:fs';
const browser=await chromium.launch();
const baseURL='http://127.0.0.1:4472';
const context=await browser.newContext({baseURL,viewport:{width:1440,height:900}});
const start=await context.newPage(); await start.goto('/app/watermark-pdf/');
const tools=await start.evaluate(async()=> (await import('/src/tools/catalog.ts')).listTools().map(({category,slug,workflow})=>({category,slug,workflow})));
console.log('catalog',tools.length,tools.filter(t=>t.category==='pdf').map(t=>t.slug));
const queue=[...tools];const results=[];
await Promise.all(Array.from({length:4},async()=>{
 const page=await context.newPage();
 let current;
 page.on('pageerror',e=>current.errors.push(e.message.slice(0,160)));
 while (queue.length) {
  const tool=queue.shift();
  current={...tool,errors:[]};
  try {
  await page.setViewportSize({width:1440,height:900});
  const r=await page.goto('/app/'+tool.slug+'/',{timeout:30000});
  if(r.status()!==200)current.errors.push('HTTP '+r.status());
  for(const width of [1440,320]) {
   if(width===320)await page.setViewportSize({width,height:690});
   const measure=await page.evaluate(async()=>{
   await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const notes = Array.from(document.querySelectorAll('main .wb-meta-notes, main .wb-instructions, main .pdf-limits-details, main .tool-hero-formats, main .limitations, main .stamp-note, main .workspace-meta, main .local-note, main .studio-note, main .total-hint')).map(el=>el.outerHTML.slice(0,110));
   const copy=(document.querySelector('main')?.textContent ?? '').match(/this tool processes files|100% local|Local processing (?:and|&) limits|Server processing and limits|Preview shows placement|One PDF at a time|Ready to process on this device/i);
   return {notes,copy:copy?.[0],overflow:document.documentElement.scrollWidth-innerWidth,app:document.body.classList.contains('app-shell'),controls:document.querySelectorAll('input,textarea,button,select').length};
   });
   if(measure.copy||measure.notes.length||measure.overflow>1||!measure.app||!measure.controls)current.errors.push([width,measure]);
  }
  } catch(e){current.errors.push(e.message.slice(0,160))}
  results.push(current);if(current.errors.length)console.log(current);
  if(results.length%50===0)console.log(results.length);
 }
}));
fs.writeFileSync('.scratch/minimal-results.json',JSON.stringify(results,null,2)); console.log('total',results.length,'flags',results.filter(t=>t.errors.length).length);await browser.close();
