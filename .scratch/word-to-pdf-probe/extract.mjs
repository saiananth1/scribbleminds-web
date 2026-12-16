import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
const data = new Uint8Array(await readFile('.scratch/word-to-pdf-probe/meeting.pdf'));
const task = getDocument({ data, useSystemFonts: true });
const pdf = await task.promise;
console.log('numPages', pdf.numPages);
for (let i=1;i<=pdf.numPages;i++){
  const c = await (await pdf.getPage(i)).getTextContent();
  console.log('--- page',i);
  console.log(c.items.flatMap(it=> 'str' in it && it.str.trim() ? [it.str] : []).join(' | '));
}
await task.destroy();
process.exit(0);
