// Probe for pdf-to-powerpoint landing guide.
// Generates the multi-page text-PDF test fixture with pdf-lib, writes it to
// tests/fixtures/examples/pdf-to-powerpoint/slides.pdf, then verifies it
// independently with pdf-lib (page count/sizes) and pdfjs (extracted text).
// Also records the server API contract from src/office/server/jobs.ts and
// src/pages/api/office-jobs/* (read in source; summarized in notes.md).
// No server is started. The :49995 curl check is done outside this script.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const fixturePath = new URL(
  '../../tests/fixtures/examples/pdf-to-powerpoint/slides.pdf',
  import.meta.url,
);

// Three Letter pages (612 x 792 pt), Helvetica, plain positioned text lines.
// Page 1 title + bullets, page 2 heading + lines, page 3 closing lines.
const pagesText = [
  ['Scribbleminds PDF Slides', 'First point about the launch plan.', 'Second point about the budget review.'],
  ['Second page heading', 'A line that should stay on page two.', 'Another page-two line for checking order.'],
  ['Closing page', 'Final line on page three.', 'End of the test deck.'],
];

const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
for (const lines of pagesText) {
  const page = pdf.addPage([612, 792]);
  lines.forEach((line, index) => {
    page.drawText(line, { x: 72, y: 720 - index * 24, size: line === lines[0] ? 18 : 14, font });
  });
}
const bytes = await pdf.save();

await mkdir(new URL('../../tests/fixtures/examples/pdf-to-powerpoint/', import.meta.url), { recursive: true });
await writeFile(fixturePath, bytes);
console.log('wrote', fixturePath.pathname);
console.log('bytes', bytes.length);
console.log('sha256', createHash('sha256').update(bytes).digest('hex'));
console.log('magic5', Buffer.from(bytes.subarray(0, 5)).toString('latin1'));

// Independent verification: pdf-lib structure.
const onDisk = await readFile(fixturePath);
const loaded = await PDFDocument.load(new Uint8Array(onDisk));
console.log('pdf-lib pages', loaded.getPageCount());
loaded.getPages().forEach((page, i) => {
  const { width, height } = page.getSize();
  console.log(`pdf-lib page${i + 1} size ${width}x${height}`);
});

// Independent verification: pdfjs extracted text per page.
const task = getDocument({ data: new Uint8Array(onDisk), useSystemFonts: true });
try {
  const doc = await task.promise;
  console.log('pdfjs pages', doc.numPages);
  for (let i = 1; i <= doc.numPages; i += 1) {
    const content = await (await doc.getPage(i)).getTextContent();
    const text = content.items
      .flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : []))
      .join(' ');
    console.log(`pdfjs page${i} text: ${text}`);
  }
} finally {
  await task.destroy();
}

console.log('expected download name if a provider later succeeds: slides.pptx');
console.log('client selection line shape: slides.pdf · <KB> KB — uploads only when you choose Upload and convert.');
