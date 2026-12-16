import { readFile, writeFile } from 'node:fs/promises';
import { convertDocument } from '@matbee/libreoffice-converter/server';
const bytes = await readFile('tests/fixtures/office/meeting.docx');
console.log('input bytes', bytes.length);
const wasmPath = new URL('../../node_modules/@matbee/libreoffice-converter/wasm/', import.meta.url).pathname;
console.log('wasmPath', wasmPath);
const result = await convertDocument(new Uint8Array(bytes), { outputFormat: 'pdf', inputFormat: 'docx' }, { wasmPath });
const data = result.data; // Uint8Array
console.log('output bytes', data.length, 'magic', Buffer.from(data.subarray(0,5)).toString());
await writeFile('.scratch/word-to-pdf-probe/meeting.pdf', data);
console.log('written');
process.exit(0);
