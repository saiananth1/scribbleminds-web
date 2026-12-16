import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Deterministic text-PDF fixture for the pdf-to-word landing spec.
// Spec: 1 page, one heading, one paragraph line, two list lines.
// Fixed dates/metadata so re-runs produce byte-identical output.
const FIXED_DATE = new Date('2024-01-01T00:00:00.000Z');
const LINES = [
  { text: 'Scribbleminds PDF to Word Notes', bold: true, size: 20, y: 720 },
  { text: 'Summary line for the pdf to word export check.', bold: false, size: 12, y: 692 },
  { text: '- First export item', bold: false, size: 12, y: 668 },
  { text: '- Second export item', bold: false, size: 12, y: 650 },
];

async function buildPdf() {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Scribbleminds PDF to Word Notes');
  pdf.setAuthor('Scribbleminds');
  pdf.setSubject('PDF to Word export check fixture');
  pdf.setKeywords(['pdf-to-word', 'fixture']);
  pdf.setCreationDate(FIXED_DATE);
  pdf.setModificationDate(FIXED_DATE);
  pdf.setProducer('Scribbleminds pdf-to-word probe');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([612, 792]);
  for (const line of LINES) {
    page.drawText(line.text, { x: 72, y: line.y, size: line.size, font: line.bold ? bold : regular });
  }
  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

async function extractText(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  let done = false;
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const content = await (await pdf.getPage(i)).getTextContent();
      pages.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
    }
    done = true;
    return { pageCount: pdf.numPages, pages };
  } finally {
    if (done) await task.destroy();
  }
}

const scratchDir = new URL('.', import.meta.url);
const fixturePath = new URL('../../tests/fixtures/examples/pdf-to-word/notes.pdf', import.meta.url);
await mkdir(scratchDir, { recursive: true });
await mkdir(new URL('../../tests/fixtures/examples/pdf-to-word/', import.meta.url), { recursive: true });

const bytes = await buildPdf();
await writeFile(new URL('notes.pdf', scratchDir), bytes);
await writeFile(fixturePath, bytes);

// Re-read from disk and verify with pdf-lib + pdf.js independently.
const onDisk = await readFile(fixturePath);
if (!onDisk.equals(bytes)) throw new Error('fixture on disk differs from built bytes');
const doc = await PDFDocument.load(onDisk);
const { pageCount, pages } = await extractText(onDisk);
const text = pages.join('\n');
for (const expected of [
  'Scribbleminds PDF to Word Notes',
  'Summary line for the pdf to word export check.',
  'First export item',
  'Second export item',
]) {
  if (!text.includes(expected)) throw new Error(`missing expected text: ${expected} (got: ${text})`);
}
const sha256 = createHash('sha256').update(onDisk).digest('hex');
console.log(JSON.stringify({
  fixture: 'tests/fixtures/examples/pdf-to-word/notes.pdf',
  bytes: onDisk.length,
  sha256,
  magic: onDisk.subarray(0, 5).toString('utf8'),
  pdfLibPageCount: doc.getPageCount(),
  pdfJsPageCount: pageCount,
  extractedText: text,
  under10MiB: onDisk.length <= 10 * 1024 * 1024,
}, null, 2));
