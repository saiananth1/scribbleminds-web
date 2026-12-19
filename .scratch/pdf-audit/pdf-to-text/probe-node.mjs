// Independent Node-side extraction of the corpus with pdfjs-dist.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const files = (await readdir(dir)).filter((f) => f.endsWith('.pdf')).sort();

async function extract(file) {
  const data = new Uint8Array(await readFile(path.join(dir, file)));
  const task = getDocument({ data: new Uint8Array(data), useSystemFonts: true, stopAtErrors: true });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const content = await (await doc.getPage(i)).getTextContent();
      const text = content.items.map((item) => ('str' in item ? item.str : '')).join(' ').replace(/\s+/g, ' ').trim();
      pages.push(text);
    }
    return { pages };
  } catch (err) {
    return { error: `${err?.name}: ${err?.message}` };
  } finally {
    await task.destroy();
  }
}

for (const file of files) {
  const res = await extract(file);
  if (res.error) {
    console.log(`\n## ${file} -> ERROR ${res.error}`);
  } else {
    const words = res.pages.join(' ').trim().split(/\s+/).filter(Boolean).length;
    console.log(`\n## ${file} -> ${res.pages.length} pages, ${words} words`);
    res.pages.slice(0, 3).forEach((p, i) => console.log(`  P${i + 1}: ${JSON.stringify(p.slice(0, 160))}`));
    if (res.pages.length > 3) console.log(`  ... P${res.pages.length}: ${JSON.stringify(res.pages.at(-1).slice(0, 120))}`);
  }
}
