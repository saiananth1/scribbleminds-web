import { degrees, rgb, popGraphicsState, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { ToolError, type ToolJob, type ToolResult } from '../types';
import { loadEditablePdf, savePdf, beginVisiblePage } from './edit-pdf';
import { watermarkOpacity } from './limits';
import { marginPresets, stampLayout } from './page-layout';
import { addResult, pdfStem } from './pdf-files';

function drawStamp(
  page: PDFPage,
  font: PDFFont,
  text: string,
  kind: 'numbered' | 'watermarked',
  position: string,
  margin: string,
  opacity: number,
) {
  const pageSize = beginVisiblePage(page);
  const numbering = kind === 'numbered';
  const { x, y, size, angle } = stampLayout(pageSize, text, numbering ? position : undefined, margin);
  page.drawText(text, {
    font, size, x, y, rotate: degrees(angle),
    color: numbering ? rgb(0, 0, 0) : rgb(0.24, 0.28, 0.33),
    opacity,
  });
  page.pushOperators(popGraphicsState());
}

export async function stampPdf({ files, fields, signal }: ToolJob, kind: 'numbered' | 'watermarked') {
  const file = files.pdf[0];
  const pdf = await loadEditablePdf(file, signal);
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const start = fields.start;
  const watermark = String(fields.text ?? '').trim();
  const position = typeof fields.position === 'string' &&
    /^(top|bottom)-(left|center|right)$/.test(fields.position) ? fields.position : 'bottom-center';
  const margin = typeof fields.margin === 'string' && fields.margin in marginPresets ? fields.margin : 'standard';
  if (kind === 'numbered' && (typeof start !== 'number' || !Number.isInteger(start) || start < 1 || start > 999999)) {
    throw new ToolError('Enter a starting number from 1 to 999,999.');
  }
  const opacity = kind === 'numbered' ? 100 : fields.opacity ?? watermarkOpacity.initial;
  if (typeof opacity !== 'number' || !Number.isInteger(opacity) || opacity < watermarkOpacity.min || opacity > watermarkOpacity.max) {
    throw new ToolError('Choose a watermark opacity from 1% to 100%.');
  }
  if (kind === 'watermarked') {
    if (!watermark || watermark.length > 80 || /[\p{C}]/u.test(watermark)) {
      throw new ToolError('Enter one line of watermark text, up to 80 characters.');
    }
    try {
      font.encodeText(watermark);
    } catch {
      throw new ToolError('Some characters are unavailable in the watermark font. Use Latin text and common punctuation.');
    }
  }
  const pages = pdf.getPages();
  for (const [index, page] of pages.entries()) {
    signal.throwIfAborted();
    drawStamp(page, font, kind === 'numbered' ? String(Number(start) + index) : watermark, kind, position, margin, opacity / 100);
  }
  const results: ToolResult[] = [];
  if (kind === 'numbered') {
    const first = Number(start);
    addResult(results, await savePdf(pdf, `${pdfStem(file.name)}-numbered.pdf`, signal));
    results[0].note = `Numbered ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}, ${first}–${first + pages.length - 1}.`;
  } else {
    addResult(results, await savePdf(pdf, `${pdfStem(file.name)}-watermarked.pdf`, signal));
    const shown = watermark.length > 60 ? `${watermark.slice(0, 60)}…` : watermark;
    results[0].note = `Stamped with “${shown}” on ${pages.length === 1 ? '1 page' : `all ${pages.length} pages`}.`;
  }
  return results;
}
