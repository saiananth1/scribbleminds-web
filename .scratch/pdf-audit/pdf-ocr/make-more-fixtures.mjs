import { readFile, writeFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-ocr';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';

// Page 1: real selectable text from simple-3p.pdf; page 2: image-only scan page.
const source = await PDFDocument.load(await readFile(`${CORPUS}/simple-3p.pdf`));
const scanDoc = await PDFDocument.load(await readFile(`${OUT}/fixture-scan-text-1p.pdf`));
const output = await PDFDocument.create();
const [textPage] = await output.copyPages(source, [0]);
output.addPage(textPage);
const [scanPage] = await output.copyPages(scanDoc, [0]);
output.addPage(scanPage);
await writeFile(`${OUT}/fixture-text-plus-scan.pdf`, await output.save());

// An oversized (11 MB) but otherwise valid-looking PDF for the picker limit.
const big = await PDFDocument.create();
big.addPage([612, 792]);
const bytes = await big.save();
const padded = new Uint8Array(11 * 1024 * 1024);
padded.set(bytes.subarray(0, bytes.length - 8), 0);
padded.set(bytes.subarray(bytes.length - 8), padded.length - 8);
await writeFile(`${OUT}/fixture-oversized.pdf`, padded);
console.log('written fixture-text-plus-scan.pdf and fixture-oversized.pdf');
