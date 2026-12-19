import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/markdown-to-pdf';

async function fullText(path) {
  const task = getDocument({ data: new Uint8Array(await readFile(path)), useSystemFonts: true });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const c = await (await doc.getPage(i)).getTextContent();
    pages.push(c.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim());
  }
  await task.destroy();
  return { pages, all: pages.join(' ') };
}

// long-doc: every line marker must survive page breaks.
{
  const { pages, all } = await fullText(`${OUT}/downloads/long-doc.pdf`);
  const missing = [];
  for (let i = 1; i <= 220; i++) {
    const expected = i % 17 === 0 ? `Section ${i}` : i % 11 === 0 ? `bullet item ${i}` : `Paragraph line ${i}`;
    if (!all.includes(expected)) missing.push(expected);
  }
  console.log('long-doc pages:', pages.length, 'missing markers:', missing.length, missing.slice(0, 10));
}

// multi-page: Part 90 + final code line somewhere.
{
  const { pages, all } = await fullText(`${OUT}/downloads/multi-page.pdf`);
  console.log('multi-page pages:', pages.length,
    'Part 90 present:', all.includes('Part 90'),
    'code-line-89 present:', all.includes('code-line-89'),
    'row-89 present:', all.includes('row-89'));
  const missingParts = [];
  for (let i = 1; i <= 90; i++) {
    if (!all.includes(`Part ${i}`)) missingParts.push(i);
    if (!all.includes(`row-${i - 1}`)) missingParts.push(`row-${i - 1}`);
    if (!all.includes(`code-line-${i - 1}`)) missingParts.push(`code-line-${i - 1}`);
  }
  console.log('multi-page missing:', missingParts.length, missingParts.slice(0, 10));
}
