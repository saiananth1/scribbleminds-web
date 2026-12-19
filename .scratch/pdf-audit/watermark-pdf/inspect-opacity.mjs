// Inspect gState/opacity in downloaded watermarked PDFs via pdfjs operator list + text extraction.
import { readFile } from 'node:fs/promises';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

const opNames = Object.fromEntries(Object.entries(OPS).map(([k, v]) => [v, k]));
for (const opacity of ['1', '30', '100']) {
  const bytes = await readFile(`/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/watermark-pdf/downloads/opacity-${opacity}.pdf`);
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const doc = await task.promise;
  const page = await doc.getPage(1);
  const ops = await page.getOperatorList();
  const states = [];
  for (let i = 0; i < ops.fnArray.length; i += 1) {
    const fn = ops.fnArray[i];
    if (fn === OPS.setGState) states.push(ops.argsArray[i]);
    if (fn === OPS.showText) states.push(['showText', JSON.stringify(ops.argsArray[i]).slice(0, 300)]);
  }
  const content = await page.getTextContent();
  console.log(`opacity ${opacity}:`, JSON.stringify(states).slice(0, 900));
  console.log('  text:', JSON.stringify(content.items.map((i) => i.str).filter((s) => s.trim()).slice(0, 8)));
  await task.destroy();
}
