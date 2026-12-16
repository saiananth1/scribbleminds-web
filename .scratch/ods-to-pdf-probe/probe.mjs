import { readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

const path = new URL('../../tests/fixtures/examples/ods-to-pdf/ledger.ods', import.meta.url);
const buf = readFileSync(path);
console.log('bytes', buf.length);
console.log('magic hex', buf.subarray(0,4).toString('hex'));

// Minimal zip reader supporting stored + deflate, respecting local header
function listZip(zip) {
  const entries=[];
  let offset=0;
  while(offset+30<=zip.length){
    if(zip.readUInt32LE(offset)!==0x04034b50) break;
    const method=zip.readUInt16LE(offset+8);
    const compressed=zip.readUInt32LE(offset+18);
    const uncompressed=zip.readUInt32LE(offset+22);
    const nameLen=zip.readUInt16LE(offset+26);
    const extraLen=zip.readUInt16LE(offset+28);
    const name=zip.subarray(offset+30, offset+30+nameLen).toString('utf8');
    const dataStart=offset+30+nameLen+extraLen;
    const data=zip.subarray(dataStart, dataStart+compressed);
    let content=null;
    if(method===0) content=Buffer.from(data);
    else if(method===8) content=inflateRawSync(data);
    entries.push({name, method, compressed, uncompressed, content});
    offset=dataStart+compressed;
  }
  return entries;
}

const entries=listZip(buf);
for(const e of entries) console.log(e.name, `method=${e.method} compressed=${e.compressed} uncompressed=${e.uncompressed} inflen=${e.content?.length}`);

const mimetype=entries.find(e=>e.name==='mimetype')?.content?.toString('utf8');
console.log('mimetype:', mimetype);

const contentXml=entries.find(e=>e.name==='content.xml')?.content?.toString('utf8') ?? '';
console.log('\n--- content.xml (first 6000) ---\n', contentXml.slice(0,6000));
writeFileSync(new URL('./content.xml', import.meta.url), contentXml);

// Parse sheets without external XML parser: regex/split on table:table
// Sheet names
const sheetMatches=[...contentXml.matchAll(/<table:table[^>]*table:name="([^"]*)"[^>]*>/g)];
console.log('\nsheets (table:name in order):', sheetMatches.map(m=>m[1]));

// For each sheet, extract substring until next table:table or end of spreadsheet
function sheetSlice(index){
  const start=sheetMatches[index].index;
  const end=index+1<sheetMatches.length? sheetMatches[index+1].index : contentXml.indexOf('</office:spreadsheet>', start);
  return contentXml.slice(start, end===-1? undefined:end);
}
function decodeXml(s){
  return s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
}
function cellTexts(slice){
  // cells: <table:table-cell ...> ... <text:p>TEXT</text:p> ... </table:table-cell>
  // plus self-closing formula cells <table:table-cell .../>
  const cells=[];
  const re=/<table:(?:table-cell|covered-table-cell)\b[^>]*?(?:\/>|>([\s\S]*?)<\/table:(?:table-cell|covered-table-cell)>)/g;
  let m;
  while((m=re.exec(slice))){
    const inner=m[1] ?? '';
    const opening=m[0].slice(0, m[0].indexOf('>')+1);
    const formula=/table:formula="([^"]*)"/.exec(opening)?.[1] ?? null;
    const valType=/office:value-type="([^"]*)"/.exec(opening)?.[1] ?? null;
    const val=/office:value="([^"]*)"/.exec(opening)?.[1] ?? null;
    const dateVal=/office:date-value="([^"]*)"/.exec(opening)?.[1] ?? null;
    const repeats=/table:number-columns-repeated="(\d+)"/.exec(opening)?.[1] ?? null;
    const texts=[...inner.matchAll(/<text:p[^>]*>([\s\S]*?)<\/text:p>/g)].map(x=>decodeXml(x[1].replace(/<[^>]+>/g,'')));
    cells.push({valType,val,dateVal,formula: formula?decodeXml(formula):null,repeats,texts});
  }
  return cells;
}

const summary=[];
sheetMatches.forEach((sm, idx)=>{
  const slice=sheetSlice(idx);
  const rowCount=(slice.match(/<table:table-row\b/g)||[]).length;
  const colEls=(slice.match(/<table:table-column\b/g)||[]).length;
  const colRepeats=[...slice.matchAll(/<table:table-column[^>]*table:number-columns-repeated="(\d+)"/g)].map(m=>Number(m[1]));
  const explicitCols=[...slice.matchAll(/<table:table-column\b[^>]*>/g)].map(m=>m[0]);
  const cells=cellTexts(slice);
  const nonEmpty=cells.filter(c=>c.texts.join(' ').trim()!=='');
  console.log(`\nSheet ${idx+1}: "${sm[1]}" rowElements=${rowCount} columnElements=${colEls} colRepeats=${colRepeats.join(',')} cellsParsed=${cells.length} nonEmptyCells=${nonEmpty.length}`);
  console.log(' column tags:', explicitCols.slice(0,6));
  console.log(' first non-empty cells:');
  for(const c of nonEmpty.slice(0,12)) console.log('  ', c);
  // print ranges / named expressions / page styles hints
  const printRanges=[...slice.matchAll(/table:print-ranges="([^"]*)"/g)].map(m=>m[1]);
  const named=[...slice.matchAll(/<table:named-expression[^>]*table:name="([^"]*)"[^>]*table:base-cell-address="([^"]*)"[^>]*table:expression="([^"]*)"/g)];
  console.log(' print-ranges attr:', printRanges);
  // also search whole doc for print ranges
  summary.push({name:sm[1], rowElements:rowCount, columnElements:colEls, colRepeats, cellsParsed:cells.length, nonEmptyCells:nonEmpty.length, firstCells:nonEmpty.slice(0,12), printRanges});
});

console.log('\n--- whole content.xml searches ---');
for(const pat of [/print-ranges="([^"]*)"/g, /<table:table[^>]*>/g, /table:formula="([^"]*)"/g, /office:value-type="([^"]*)"/g]){
  console.log(pat, [...contentXml.matchAll(pat)].slice(0,30).map(m=>m[0].slice(0,220)));
}
const stylesXml=entries.find(e=>e.name==='styles.xml')?.content?.toString('utf8') ?? '';
console.log('\nstyles.xml length', stylesXml.length);
console.log('styles print/page hints:', [...stylesXml.matchAll(/style:page-layout[^>]*>|<style:master-page[^>]*>|print-ranges[^>]*>/g)].map(m=>m[0].slice(0,300)).slice(0,10));
console.log('content page hints:', [...contentXml.matchAll(/style:page-layout[^>]*>|<style:master-page[^>]*>|master-page-name="([^"]*)"/g)].map(m=>m[0].slice(0,300)).slice(0,20));

const manifest=entries.find(e=>e.name==='META-INF/manifest.xml')?.content?.toString('utf8') ?? '';
console.log('\nmanifest:\n', manifest.slice(0,2000));

writeFileSync(new URL('./summary.json', import.meta.url), JSON.stringify({bytes:buf.length, mimetype, entries:entries.map(e=>({name:e.name,method:e.method,compressed:e.compressed,uncompressed:e.uncompressed})), sheets:summary}, null, 2));
console.log('\nwrote summary.json + content.xml');
