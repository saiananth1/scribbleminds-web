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
fs.writeFileSync(out('pair-base-3p.pdf'), base);
fs.writeFileSync(out('pair-identical.pdf'), base);

// one page changed (page 2)
const onePage = await makePdf([p1, ['Second page contains a lease clause about deposits.', 'Refund within fourteen days.'], p3]);
fs.writeFileSync(out('pair-one-page-changed.pdf'), onePage);

// one word changed (page 1: quick -> slow)
const oneWord = await makePdf([['The slow brown fox jumps over the lazy dog.', ...p1.slice(1)], p2, p3]);
fs.writeFileSync(out('pair-one-word-changed.pdf'), oneWord);

// reordered pages (2 and 3 swapped)
const reordered = await makePdf([p1, p3, p2]);
fs.writeFileSync(out('pair-reordered.pdf'), reordered);

// different page counts
const longer = await makePdf([p1, p2, p3, p4]);
fs.writeFileSync(out('pair-extra-page.pdf'), longer);
const shorter = await makePdf([p1, p2]);
fs.writeFileSync(out('pair-two-pages.pdf'), shorter);

// identical text but pages re-rendered: same words, different page layout? skip
console.log('fixtures written to', outDir);
