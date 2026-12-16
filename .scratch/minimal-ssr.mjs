import fs from 'node:fs';
const base='http://127.0.0.1:4472';
const tools=JSON.parse(fs.readFileSync('.scratch/minimal-results.json')).map(({slug,workflow})=>({slug,workflow}));
const index=await (await fetch(base+'/app/')).text();
const reports=[];
const queue=[...tools];
await Promise.all(Array.from({length:2},async()=>{
 while(queue.length){
  const {slug,workflow}=queue.shift();
  const path='/app/'+slug+'/';
  const errors=[];
  if(!index.includes('href="'+path+'"')) errors.push('missing index');
  const r=await fetch(base+path);
  const html=await r.text();
  const main=html.match(/<main\b[\s\S]*?<\/main>/)?.[0]?.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'')??'';
  if(!r.ok||!main.includes('button'))errors.push('HTTP '+r.status+' or missing controls');
  const stripped=main.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');
  const note=stripped.match(/Your results will appear here|this tool processes files|100% local|Local processing (?:and|&(?:amp;)?) limits|Server processing and limits|Preview shows placement|One PDF at a time|Ready to process on this device|How to use |[0-9] MB per file|[0-9] MB and [0-9]+ pages/i);
  if(note)errors.push(note[0]);
  if(/class="[^"]*(?:wb-meta-notes|wb-instructions|pdf-limits-details|tool-hero-formats|\blimitations\b|stamp-note|workspace-meta|local-note|studio-note|total-hint)/.test(main))errors.push('legacy block');
  if(errors.length)console.log(slug,errors);
  reports.push({slug,workflow,errors});
 }
}));
console.log(Object.entries(Object.groupBy(reports,r=>r.workflow)).map(([w,l])=>[w,l.length]));
console.log('checked',reports.length,'flags',reports.filter(r=>r.errors.length).length);
fs.writeFileSync('.scratch/minimal-pages.json',JSON.stringify(reports,null,2));
