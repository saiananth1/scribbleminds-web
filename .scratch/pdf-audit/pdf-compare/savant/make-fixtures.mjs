import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.dirname(new URL(import.meta.url).pathname);
const out = (name) => path.join(outDir, name);

async function makePdf(pages) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  pages.forEach((lines, i) => {
    const page = doc.addPage([612, 792]);
    if (lines === null) return;
    page.drawText(`Page ${i + 1} header`, { x: 50, y: 742, size: 14, font });
    lines.forEach((line, li) => {
      page.drawText(line, { x: 50, y: 700 - li * 20, size: 12, font, color: rgb(0, 0, 0) });
    });
  });
  return Buffer.from(await doc.save());
}

const p1 = ['The quick brown fox jumps over the lazy dog.', 'Alpha bravo charlie delta echo foxtrot.'];
const p2 = ['Second page contains a lease clause about rent.', 'Payment is due on the first day of each month.'];
const p3 = ['Third page lists the garden inventory.', 'Tomato basil rosemary and thyme.'];
const p4 = ['Fourth page was appended after the revision.', 'Extra clause: notice period is thirty days.'];

const base = await makePdf([p1, p2, p3]);
fs.writeFileSync(out('s-base-3p.pdf'), base);
fs.writeFileSync(out('s-identical.pdf'), await makePdf([p1, p2, p3]));

fs.writeFileSync(out('s-one-page-changed.pdf'), await makePdf([p1, ['Second page contains a lease clause about deposits.', 'Refund within fourteen days.'], p3]));
fs.writeFileSync(out('s-one-word-changed.pdf'), await makePdf([['The slow brown fox jumps over the lazy dog.', ...p1.slice(1)], p2, p3]));
fs.writeFileSync(out('s-reordered.pdf'), await makePdf([p1, p3, p2]));
fs.writeFileSync(out('s-extra-page.pdf'), await makePdf([p1, p2, p3, p4]));
fs.writeFileSync(out('s-two-pages.pdf'), await makePdf([p1, p2]));
fs.writeFileSync(out('s-one-page.pdf'), await makePdf([p1]));

// extra blank page appended (page 4 has no text at all)
fs.writeFileSync(out('s-extra-blank-page.pdf'), await makePdf([p1, p2, p3, null]));

// very long file name for layout / truncation checks
fs.copyFileSync(out('s-base-3p.pdf'), out('s-' + 'extremely-long-document-name-'.repeat(4) + 'base.pdf'));

// zero-page PDF
const empty = await PDFDocument.create();
fs.writeFileSync(out('s-empty-pages.pdf'), Buffer.from(await empty.save()));

console.log('fixtures written to', outDir);
