import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { textUnits } from '../pdf/page-layout';
import { DocumentError, PdfText, pdfFilename } from './text-pdf';

const margin = 36;
const usable = 612 - margin * 2;
const headerSize = 10;
const cellSize = 9;
const rowHeight = 16;

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let i = 0;
  const pushCell = () => { row.push(cell); cell = ''; };
  const pushRow = () => { rows.push(row); row = []; };
  while (i < text.length) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') { cell += '"'; i += 2; continue; }
        quoted = false; i += 1; continue;
      }
      cell += char; i += 1; continue;
    }
    if (char === '"') { quoted = true; i += 1; continue; }
    if (char === ',') { pushCell(); i += 1; continue; }
    if (char === '\n') { pushCell(); pushRow(); i += 1; continue; }
    cell += char; i += 1;
  }
  pushCell();
  if (row.length > 1 || row[0].trim() !== '' || rows.length === 0) pushRow();
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export async function csvPdf(text: string, signal: AbortSignal) {
  if (!text.trim()) throw new DocumentError('invalid');
  const rows = parseCsv(text.replace(/\r\n?/g, '\n'));
  if (!rows.length) throw new DocumentError('invalid');
  const columns = Math.max(...rows.map((r) => r.length));
  if (columns < 1 || columns > 12) throw new DocumentError('invalid');
  if (rows.length > 200) throw new DocumentError('pages');
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const writer = new PdfText(document, regular);
  const colWidth = usable / columns;
  const renderRow = (cells: string[], header: boolean) => {
    if (writer.y - rowHeight < margin) writer.nextPage();
    const font = header ? bold : regular;
    const face = header ? StandardFonts.HelveticaBold : StandardFonts.Helvetica;
    const maxSize = header ? headerSize : cellSize;
    const maxWidth = colWidth - 8;
    for (let c = 0; c < columns; c += 1) {
      const value = (cells[c] ?? '').trim();
      if (![...value].every((ch) => (writer.characters as Set<number>).has(ch.codePointAt(0)!))) {
        throw new DocumentError('characters');
      }
      const x = margin + c * colWidth;
      writer.page.drawRectangle({ x, y: writer.y - rowHeight, width: colWidth, height: rowHeight, borderWidth: 0.75, borderColor: rgb(0.65, 0.65, 0.65) });
      if (value) {
        // Keep the existing character cap and shorten further when even 7.5 pt would overflow.
        let shown = value.length > 48 ? `${value.slice(0, 47)}…` : value;
        let units = textUnits(shown, face);
        if (units * 7.5 > maxWidth) {
          units = textUnits('…', face);
          let end = 0;
          for (const char of value) {
            const advance = textUnits(char, face);
            if (end >= 47 || (units + advance) * 7.5 > maxWidth) break;
            units += advance;
            end++;
          }
          shown = value.slice(0, end) + '…';
        }
        const size = Math.min(maxSize, maxWidth / units);
        writer.page.drawText(shown, { x: x + 4, y: writer.y - rowHeight + 4, size, font });
      }
      signal.throwIfAborted();
    }
    writer.y -= rowHeight;
  };
  renderRow(rows[0], true);
  for (const row of rows.slice(1)) renderRow(row, false);
  return document.save();
}

export function csvFilename(name: string) {
  return pdfFilename(name);
}
