import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName } from 'pdf-lib';
const doc = await PDFDocument.load(await readFile('.scratch/pdf-audit/pdf-remove-metadata/fixture-xmp.pdf'));
doc.setProducer('');
doc.setCreator('');
const out = await doc.save({ updateMetadata: false });
const re = await PDFDocument.load(out);
console.log('producer after:', JSON.stringify(re.getProducer()), 'creator:', JSON.stringify(re.getCreator()));
