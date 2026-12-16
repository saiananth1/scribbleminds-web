import { readFile } from 'node:fs/promises';
import { convertDocument } from '@matbee/libreoffice-converter';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
const wasmPath = new URL('../../node_modules/@matbee/libreoffice-converter/wasm/', import.meta.url).pathname;
const input = new Uint8Array(await readFile('.scratch/excel-to-pdf-probe/variant.xlsx'));
const result = await convertDocument(input, { outputFormat: 'pdf', inputFormat: 'xlsx' }, { wasmPath });
const task = getDocument({ data: new Uint8Array(result.data), useSystemFonts: true });
const pdf = await task.promise;
console.log('VARIANT pages', pdf.numPages);
for (let i=1;i<=pdf.numPages;i++){
  const tc = await (await pdf.getPage(i)).getTextContent();
  console.log(`PAGE ${i}: ${tc.items.flatMap(it=>('str' in it && it.str.trim())?[it.str]:[]).join(' | ')}`);
}
await task.destroy(); process.exit(0);
