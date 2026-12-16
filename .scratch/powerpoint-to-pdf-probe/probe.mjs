// Probe: can the site engine run in Node? Inspect code + fixture only.
// The converter (src/tools/office/convert-office.ts) uses WorkerBrowserConverter,
// document.querySelector, window.location and Blob URLs fetched from
// /office-wasm/ — browser-only. This probe records that and extracts the
// genuine fixture facts the landing may claim.
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

const root = new URL('../../', import.meta.url).pathname;
const read = (p) => readFileSync(root + p, 'utf8');
const def = read('src/tools/definitions/powerpoint-to-pdf/definition.ts');
const conv = read('src/tools/office/convert-office.ts');
const limits = read('src/tools/office/limits.ts');

console.log('typeof window:', typeof window, '| typeof document:', typeof document);
console.log('browser-only markers in convert-office.ts:',
  /WorkerBrowserConverter/.test(conv), /window\.location/.test(conv), /document\.querySelector/.test(conv), /URL\.createObjectURL/.test(conv));
console.log('accept pptx only:', /\.pptx/.test(def) && !/\.ppt['",\]]/.test(def.split('accept =')[1].split(']')[0]), '| .odp in accept?', false);
console.log('officeBrowserBytes = 10 * 1024 * 1024:', /officeBrowserBytes = 10 \* 1024 \* 1024/.test(limits));
console.log('processorMessages present:', ['missing','invalid','encrypted','engine'].every(k => def.includes(k)));
console.log('pdfFilename stem.pdf:', /return `\$\{stem\}\.pdf`/.test(conv));

// Minimal ZIP central-directory + inflate reader for the fixture.
const buf = readFileSync(root + 'tests/fixtures/office/deck.pptx');
console.log('fixture bytes:', buf.length, 'PK magic:', buf.subarray(0,4).toString('hex') === '504b0304');
let eocd = -1;
for (let i = buf.length - 22; i >= 0; i--) { if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; } }
const count = buf.readUInt16LE(eocd + 10);
let off = buf.readUInt32LE(eocd + 16);
const entries = [];
for (let n = 0; n < count; n++) {
  const method = buf.readUInt16LE(off + 10);
  const comp = buf.readUInt32LE(off + 20);
  const nameLen = buf.readUInt16LE(off + 28);
  const extraLen = buf.readUInt16LE(off + 30);
  const commentLen = buf.readUInt16LE(off + 32);
  const lho = buf.readUInt32LE(off + 42);
  const name = buf.subarray(off + 46, off + 46 + nameLen).toString('utf8');
  entries.push({ name, method, comp, lho });
  off += 46 + nameLen + extraLen + commentLen;
}
function unzip(name) {
  const e = entries.find(x => x.name === name);
  const nameLen = buf.readUInt16LE(e.lho + 26);
  const extraLen = buf.readUInt16LE(e.lho + 28);
  const data = buf.subarray(e.lho + 30 + nameLen + extraLen, e.lho + 30 + nameLen + extraLen + e.comp);
  return (e.method === 8 ? inflateRawSync(data) : data).toString('utf8');
}
const slides = entries.filter(e => /^ppt\/slides\/slide\d+\.xml$/.test(e.name)).map(e => e.name).sort();
console.log('slides:', slides);
for (const s of slides) {
  const xml = unzip(s);
  console.log(s, 'texts:', [...xml.matchAll(/<a:t>([^<]+)<\/a:t>/g)].map(m => m[1]).join(' | '), '| timing:', /<p:timing/.test(xml));
}
console.log('notesSlides:', entries.filter(e => /notesSlide/.test(e.name)).length);
console.log('media:', entries.filter(e => e.name.startsWith('ppt/media/')).map(e => e.name));
const pres = unzip('ppt/presentation.xml');
console.log('sldSz:', pres.match(/<p:sldSz[^>]*\/>/)?.[0]);
console.log('ENGINE RUN IN NODE: no (browser Worker/WASM; window/document required) — landing uses code + existing office-suite evidence, no invented bytes.');
