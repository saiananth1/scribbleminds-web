import { StandardFonts, rgb } from 'pdf-lib';
import { ToolError, type ToolJob, type ToolResult } from '../types';
import { loadEditablePdf, savePdf, visibleBox } from './edit-pdf';
import { addResult, pdfStem } from './pdf-files';

export async function signPdf({ files, fields, signal }: ToolJob): Promise<ToolResult[]> {
  const file = files.pdf[0];
  const name = String(fields.name ?? '').trim();
  if (!name || name.length > 80 || /[\p{C}]/u.test(name)) {
    throw new ToolError('Enter your name as you want it to appear, up to 80 characters.');
  }
  const pdf = await loadEditablePdf(file, signal);
  const pages = pdf.getPages();
  if (!pages.length) throw new ToolError('Choose a PDF with at least one page.');
  const page = pages[pages.length - 1];
  const font = await pdf.embedFont(StandardFonts.HelveticaOblique);
  const labelFont = await pdf.embedFont(StandardFonts.Helvetica);
  try {
    font.encodeText(name);
  } catch {
    throw new ToolError('Some characters are unavailable in the signature font. Use Latin text and common punctuation.');
  }
  const box = visibleBox(page);
  const date = new Date().toISOString().slice(0, 10);
  const signature = name;
  const meta = `Signed by ${name} on ${date}`;
  const size = Math.min(28, (box.width * 0.7) / Math.max(1, font.widthOfTextAtSize(signature, 1)));
  page.drawLine({
    start: { x: box.x + 36, y: box.y + 64 },
    end: { x: box.x + Math.min(box.width - 36, 36 + font.widthOfTextAtSize(signature, size) + 24), y: box.y + 64 },
    thickness: 1,
    color: rgb(0, 0, 0),
  });
  page.drawText(signature, { x: box.x + 40, y: box.y + 70, size, font, color: rgb(0, 0, 0) });
  page.drawText(meta, { x: box.x + 40, y: box.y + 48, size: 9, font: labelFont, color: rgb(0.2, 0.2, 0.2) });
  signal.throwIfAborted();
  const results: ToolResult[] = [];
  addResult(results, await savePdf(pdf, `${pdfStem(file.name)}-signed.pdf`, signal));
  return results;
}
