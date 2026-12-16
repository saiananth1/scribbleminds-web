import { readFile, writeFile } from 'node:fs/promises';
import { convertDocument } from '@matbee/libreoffice-converter';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const wasmPath = new URL('../../node_modules/@matbee/libreoffice-converter/wasm/', import.meta.url).pathname;
const input = new Uint8Array(await readFile('tests/fixtures/office/budget.xlsx'));
console.log('input bytes', input.length, 'wasmPath', wasmPath);
const result = await convertDocument(input, { outputFormat: 'pdf', inputFormat: 'xlsx' }, { wasmPath });
console.log('output bytes', result.data.length, 'mime', result.mimeType, 'filename', result.filename);
await writeFile('.scratch/excel-to-pdf-probe/budget.pdf', result.data);
const task = getDocument({ data: new Uint8Array(result.data), useSystemFonts: true });
const pdf = await task.promise;
console.log('pages', pdf.numPages);
for (let i=1;i<=pdf.numPages;i++){
  const page = await pdf.getPage(i);
  const tc = await page.getTextContent();
  const text = tc.items.flatMap(it=>('str' in it && it.str.trim())?[it.str]:[]).join(' | ');
  const vp = page.getViewport({scale:1});
  console.log(`PAGE ${i} ${vp.width}x${vp.height}: ${text}`);
}
await task.destroy();
process.exit(0);
