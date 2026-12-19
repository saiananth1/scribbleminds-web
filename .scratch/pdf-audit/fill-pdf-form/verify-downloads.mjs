import fs from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/fill-pdf-form/downloads';
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.pdf')).sort();
const summary = [];
for (const name of files) {
  const data = new Uint8Array(fs.readFileSync(path.join(dir, name)));
  try {
    const doc = await getDocument({ data, disableFontFace: true, useSystemFonts: false }).promise;
    const annotations = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      for (const a of await page.getAnnotations()) {
        if (a.fieldName) annotations.push({ page: i, name: a.fieldName, value: a.fieldValue, type: a.fieldType });
      }
    }
    summary.push({ name, pages: doc.numPages, annotations });
    await doc.destroy();
  } catch (e) {
    summary.push({ name, error: e.message });
  }
}
console.log(JSON.stringify(summary, null, 2));
