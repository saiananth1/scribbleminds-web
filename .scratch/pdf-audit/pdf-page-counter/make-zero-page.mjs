import fs from 'node:fs';
import { PDFDocument } from '/Users/sai/Documents/Scribbleminds/node_modules/pdf-lib/cjs/index.js';
const doc = await PDFDocument.create();
const bytes = await doc.save();
fs.writeFileSync('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-page-counter/zero-page.pdf', bytes);
console.log('wrote zero-page.pdf', bytes.length, 'bytes');
