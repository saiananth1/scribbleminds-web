import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const path = new URL('../../tests/fixtures/examples/odp-to-pdf/slides.odp', import.meta.url);
const zip = await readFile(path);
console.log('bytes', zip.length);
console.log('sha256', createHash('sha256').update(zip).digest('hex'));
console.log('first4hex', zip.subarray(0,4).toString('hex'));

function entries(buf){
  const out=[];
  let offset=0;
  while(offset+30<=buf.length){
    if(buf.readUInt32LE(offset)!==0x04034b50) break;
    const method=buf.readUInt16LE(offset+8);
    const compressed=buf.readUInt32LE(offset+18);
    const nameLen=buf.readUInt16LE(offset+26);
    const extraLen=buf.readUInt16LE(offset+28);
    const name=buf.subarray(offset+30,offset+30+nameLen).toString('utf8');
    const start=offset+30+nameLen+extraLen;
    const data=buf.subarray(start,start+compressed);
    let text='';
    if(method===0) text=data.toString('utf8');
    else if(method===8) text=inflateRawSync(data).toString('utf8');
    else text=`<method ${method}>`;
    out.push({name,method,compressedLength:compressed,textLength:text.length,text});
    offset=start+compressed;
  }
  return out;
}
const list=entries(zip);
for(const e of list) console.log(`ENTRY ${e.name} method=${e.method} compressed=${e.compressedLength} textLen=${e.textLength}`);
const byName=new Map(list.map(e=>[e.name,e.text]));
console.log('mimetype:', JSON.stringify(byName.get('mimetype')));
console.log('--- content.xml ---');
console.log(byName.get('content.xml'));
console.log('--- styles.xml ---');
console.log(byName.get('styles.xml'));
console.log('--- meta.xml ---');
console.log(byName.get('meta.xml'));

// Minimal XML-ish parse: draw:page per slide, presentation:class title/outline text, page-layout size
const content=byName.get('content.xml')||'';
const styles=byName.get('styles.xml')||'';
const pages=[...content.matchAll(/<draw:page\b([\s\S]*?)(?=<draw:page\b|$)/g)];
console.log('draw:page count (presentation section approx)', pages.length);
// More precise: split by <draw:page
const chunks=content.split(/<draw:page\b/).slice(1);
console.log('slide chunks', chunks.length);
chunks.forEach((chunk,i)=>{
  const name=(chunk.match(/draw:name="([^"]+)"/)||[])[1];
  const master=(chunk.match(/draw:master-page-name="([^"]+)"/)||[])[1];
  const layout=(chunk.match(/presentation:presentation-page-layout-name="([^"]+)"/)||[])[1];
  // text:p contents, strip tags
  const texts=[...chunk.matchAll(/<text:p[^>]*>([\s\S]*?)<\/text:p>/g)].map(m=>m[1].replace(/<[^>]+>/g,'').trim()).filter(Boolean);
  const notes = /<presentation:notes/.test(chunk);
  console.log(`slide${i+1} name=${name} master=${master} layout=${layout} notes=${notes} texts=${JSON.stringify(texts)}`);
});
// page layout dims in styles/content
for(const [label,xml] of [['content',content],['styles',styles]]){
  const layouts=[...xml.matchAll(/<style:page-layout\b[^>]*>([\s\S]*?)<\/style:page-layout>/g)];
  console.log(label,'page-layouts',layouts.length);
  for(const m of layouts) console.log(' ', m[0].slice(0,500).replace(/\s+/g,' '));
  const sizes=[...xml.matchAll(/<style:page-layout-properties[^>]*>/g)].map(m=>m[0]);
  console.log(label,'page-layout-properties',sizes);
  const masters=[...xml.matchAll(/<style:master-page[^>]*>/g)].map(m=>m[0]);
  console.log(label,'master-pages',masters);
}
console.log('has presentation:notes in content?', /presentation:notes/.test(content));
console.log('office:presentation present?', /<office:presentation>/.test(content));
