import { readdir, readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
const dir = new URL('./downloads/', import.meta.url).pathname;
for (const name of (await readdir(dir)).filter((n) => n.endsWith('.pdf')).sort()) {
  const bytes = await readFile(dir + name);
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const pdf = await task.promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const tc = await (await pdf.getPage(i)).getTextContent();
    pages.push(tc.items.flatMap((it) => ('str' in it && it.str.trim() ? [it.str] : [])).join(' '));
  }
  await task.destroy();
  const text = pages.join(' | ');
  console.log(`${name}: ${bytes.length} bytes, ${pdf.numPages} pages, ` +
    `title=${text.includes('Scribbleminds Budget Review')} 40=${text.includes('40')} 50=${text.includes('50')} sheet2=${text.includes('Second sheet carryover line')}`);
}
