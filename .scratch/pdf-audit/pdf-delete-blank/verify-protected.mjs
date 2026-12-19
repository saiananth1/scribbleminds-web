import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function text(bytes, password) {
  const task = getDocument({ data: new Uint8Array(bytes), password, verbosity: 0, disableWorkerRendering: true });
  const doc = await task.promise;
  try {
    const out = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      out.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' ').trim());
    }
    return out;
  } finally {
    await task.destroy();
  }
}

const original = await readFile('.scratch/pdf-edge-corpus/files/protected.pdf');
const produced = await readFile('.scratch/pdf-audit/pdf-delete-blank/out-protected-ranges.pdf');
console.log('original size', original.length, 'produced size', produced.length);
console.log('original with password:', await text(original, 'secret'));
try { console.log('original without password:', await text(original)); } catch (e) { console.log('original without password: ERROR', e.name, e.message); }
try { console.log('produced without password:', await text(produced)); } catch (e) { console.log('produced without password: ERROR', e.name, e.message); }
try { console.log('produced with password:', await text(produced, 'secret')); } catch (e) { console.log('produced with password: ERROR', e.name, e.message); }

const { PDFDocument, PDFName, PDFRawStream } = await import('pdf-lib');
const doc = await PDFDocument.load(produced, { ignoreEncryption: true });
const page = doc.getPage(0);
const contents = page.node.lookup(PDFName.of('Contents'));
const stream = doc.context.lookup(contents);
const data = stream instanceof PDFRawStream ? stream.getContents() : new Uint8Array();
console.log('content stream first 80 bytes:', JSON.stringify(new TextDecoder('latin1').decode(data.slice(0, 80))));
console.log('produced has Encrypt dict:', Boolean(doc.context.lookup(doc.context.trailerInfo.Encrypt)));
