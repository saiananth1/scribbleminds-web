import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFile } from 'node:fs/promises';
import { decrypt } from '@arshad-shah/qpdf-wasm';

const file = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-change-password/downloads/long-password.pdf';
const bytes = await readFile(file);
const full = 'L'.repeat(200);

for (const candidate of [full, 'L'.repeat(127), 'L'.repeat(128), 'L'.repeat(100)]) {
  const label = `len=${candidate.length}`;
  try {
    const d = await decrypt(bytes, candidate);
    console.log('qpdf', label, 'OPENS', d.bytes.length);
  } catch (e) {
    console.log('qpdf', label, 'fails', e.code, String(e.message).slice(0, 80));
  }
  const task = getDocument({ data: new Uint8Array(bytes), password: candidate, useSystemFonts: true });
  try {
    const pdf = await task.promise;
    console.log('pdfjs', label, 'OPENS pages', pdf.numPages);
    await task.destroy();
  } catch (e) {
    console.log('pdfjs', label, 'fails', e?.name, String(e?.message).slice(0, 80));
    await task.destroy();
  }
}
