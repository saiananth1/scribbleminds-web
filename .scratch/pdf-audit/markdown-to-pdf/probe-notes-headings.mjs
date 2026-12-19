import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/markdown-to-pdf';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });

async function convert(text, name) {
  await page.locator('.wb-md-textarea').fill(text);
  await page.waitForFunction(() => {
    const m = document.querySelector('[data-wb-meta]');
    return m && !m.hidden && m.textContent.trim() && !document.querySelector('[data-wb-run]')?.disabled;
  }, { timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-wb-actions] a[download$=".pdf"]').click()]);
  const path = `${OUT}/downloads/${name}.pdf`;
  await download.saveAs(path);
  const bytes = await readFile(path);
  const lib = await PDFDocument.load(bytes);
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const c = await (await doc.getPage(i)).getTextContent();
    pages.push({ n: i, size: (await doc.getPage(i)).getViewport({ scale: 1 }).height,
      items: c.items.map((it) => ({ str: 'str' in it ? it.str : '', y: Math.round(it.transform?.[5]), size: Math.round(it.transform?.[3] * 10) / 10 })) });
  }
  await task.destroy();
  return { pages: lib.getPageCount(), pagesData: pages };
}

// Exactly 45 note lines, no blank lines.
const notes = Array.from({ length: 45 }, (_, i) => `Note ${i + 1}`).join('\n');
const r1 = await convert(notes, 'notes-45');
console.log('45 notes, no blanks -> pages', r1.pages);
for (const p of r1.pagesData) {
  const notes = p.items.filter((i) => /^Note \d+$/.test(i.str.trim())).map((i) => i.str.trim());
  console.log(` page ${p.n} (h=${p.size}): ${notes[0]} .. ${notes.at(-1)} (${notes.length}) lastY=${p.items.at(-1)?.y}`);
}

// Heading sizes.
const r2 = await convert('# H1 heading\n\n## H2 heading\n\n### H3 heading\n\n#### H4 literal', 'heading-sizes');
console.log('heading sizes:', r2.pagesData[0].items.map((i) => `${JSON.stringify(i.str)} size=${i.size}`));
await context.close();
await browser.close();
