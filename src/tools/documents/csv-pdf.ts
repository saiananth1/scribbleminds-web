import { csvRows } from './csv-rows';
import { PDFDocument, type PDFFont, StandardFonts, rgb } from 'pdf-lib';
import { DocumentError, pdfFilename } from './text-pdf';

const margin = 36;
const usable = 612 - margin * 2;
const headerSize = 10;
const cellSize = 9;
const rowHeight = 16;

export function parseCsv(text: string) {
  const parser = csvRows();
  parser.write(text);
  return parser.finish();
}

// Emit one printable line at a time, even for cells spanning several pages.
function* wrapCell(value: string, font: PDFFont, fallback: Map<string, PDFFont>, size: number, maxWidth: number) {
  const rtl = /^[\p{Script=Arabic}\p{Script=Thaana}. ]+$/u.test(value);
  let runs: { font: PDFFont; text: string }[] = [];
  let used = 0;
  for (const ch of value) {
    const face = fallback.get(ch) ?? font;
    const advance = face.widthOfTextAtSize(ch, size);
    if (runs.length && used + advance > maxWidth) {
      yield rtl ? runs.reverse() : runs;
      runs = [];
      used = 0;
    }
    const last = runs.at(-1);
    if (last?.font === face) last.text += ch;
    else runs.push({ font: face, text: ch });
    used += advance;
  }
  yield rtl ? runs.reverse() : runs;
}

export async function csvPdf(text: string, signal: AbortSignal) {
  if (!text.trim()) throw new DocumentError('invalid');
  const rows = parseCsv(text);
  if (!rows.length) throw new DocumentError('invalid');
  const columns = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const supported = new Set(regular.getCharacterSet());
  const missing = new Set<string>();
  // A quoted CSV cell can carry line breaks; the table draws single lines.
  const cellText = (cell: string) => cell.replace(/\s+/g, ' ').trim();
  for (const row of rows) for (const cell of row) {
    for (const ch of cellText(cell)) {
      if (!supported.has(ch.codePointAt(0)!)) missing.add(ch);
    }
  }
  const { fonts: fallback } = missing.size
    ? await (await import('./csv-fonts')).csvFonts(document, missing, signal)
    : { fonts: new Map<string, PDFFont>() };
  const columnsPerPage = 12;
  const linesPerPage = Math.floor((792 - 2 * margin) / rowHeight);
  let lastYield = performance.now();
  // Print wide sheets in horizontal sections, keeping each section in row order.
  for (let start = 0; start < columns; start += columnsPerPage) {
    const count = Math.min(columnsPerPage, columns - start);
    const width = usable / count;
    let page = document.addPage([612, 792]);
    let remaining = linesPerPage;
    for (const [index, row] of rows.entries()) {
      const font = index === 0 ? bold : regular;
      const size = index === 0 ? headerSize : cellSize;
      const cells = Array.from({ length: count }, (_, c) =>
        wrapCell(cellText(row[start + c] ?? ''), font, fallback, size, width - 8));
      let lines = cells.map(cell => cell.next());
      let height = 0;
      while (lines.some(line => !line.done)) {
        signal.throwIfAborted();
        if (performance.now() - lastYield > 50) {
          await new Promise(resolve => setTimeout(resolve, 0));
          signal.throwIfAborted();
          lastYield = performance.now();
        }
        if (!remaining) {
          page = document.addPage([612, 792]);
          remaining = linesPerPage;
        }
        remaining--;
        height += rowHeight;
        const y = margin + remaining * rowHeight;
        for (const [c, line] of lines.entries()) {
          const x = margin + c * width;
          let left = x + 4;
          if (!line.done) for (const run of line.value) {
            page.drawText(run.text, { x: left, y: y + 4, size, font: run.font });
            left += run.font.widthOfTextAtSize(run.text, size);
          }
        }
        lines = cells.map(cell => cell.next());
        if (!remaining || lines.every(line => line.done)) {
          // Only draw borders at row or page boundaries, never between wrapped lines.
          for (let c = 0; c < count; c++) {
            page.drawRectangle({ x: margin + c * width, y, width, height, borderWidth: 0.75, borderColor: rgb(0.65, 0.65, 0.65) });
          }
          height = 0;
        }
      }
    }
  }
  return document.save();
}

export function csvFilename(name: string) {
  return pdfFilename(name);
}
