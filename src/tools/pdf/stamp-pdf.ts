import { degrees, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { ToolError, type ToolJob, type ToolResult } from '../types';
import { loadEditablePdf, savePdf, visibleBox } from './edit-pdf';
import { normalizeRotation } from './page-state';
import { addResult, pdfStem } from './pdf-files';

const MARGIN_PRESETS: Record<string, number> = { close: 12, standard: 24, generous: 40 };

function drawStamp(
  page: PDFPage,
  font: PDFFont,
  text: string,
  kind: 'numbered' | 'watermarked',
  position = 'bottom-center',
  margin = 'standard',
) {
  const { x, y, width, height } = visibleBox(page);
  const rotation = normalizeRotation(page.getRotation().angle);
  const sideways = rotation === 90 || rotation === 270;
  const visualWidth = sideways ? height : width;
  const visualHeight = sideways ? width : height;
  const numbering = kind === 'numbered';
  const baseSize = numbering ? 12 : 54;
  const relativeAngle = numbering ? 0 : 30;
  const angle = relativeAngle * Math.PI / 180;
  const widthAtUnitSize = font.widthOfTextAtSize(text, 1);
  const size = Math.min(baseSize, visualWidth * (numbering ? 0.9 : 0.78) / widthAtUnitSize,
    visualHeight * (numbering ? 0.15 : 0.65 / (widthAtUnitSize * Math.sin(angle) + 1)));
  const halfWidth = font.widthOfTextAtSize(text, size) / 2;
  const fullWidth = halfWidth * 2;
  const inset = Math.min(MARGIN_PRESETS[margin] ?? MARGIN_PRESETS.standard, visualHeight * 0.1);
  const sideInset = Math.min(MARGIN_PRESETS[margin] ?? MARGIN_PRESETS.standard, visualWidth * 0.1);
  const [vertical, horizontal] = String(position).split('-');
  const rows: Record<string, number> = { top: visualHeight - inset - size, bottom: inset };
  const columns: Record<string, number> = {
    left: sideInset,
    center: visualWidth / 2 - halfWidth,
    right: visualWidth - sideInset - fullWidth,
  };
  const baseline = numbering
    ? [columns[horizontal] ?? columns.center, rows[vertical] ?? rows.bottom]
    : [
        visualWidth / 2 - halfWidth * Math.cos(angle) + size / 3 * Math.sin(angle),
        visualHeight / 2 - halfWidth * Math.sin(angle) - size / 3 * Math.cos(angle),
      ];
  const [u, v] = baseline;
  const [dx, dy] = {
    0: [u, v], 90: [width - v, u], 180: [width - u, height - v], 270: [v, height - u],
  }[rotation] ?? [u, v];
  page.drawText(text, {
    font, size, x: x + dx, y: y + dy, rotate: degrees(rotation + relativeAngle),
    color: numbering ? rgb(0, 0, 0) : rgb(0.24, 0.28, 0.33),
    opacity: numbering ? 1 : 0.3,
  });
}

export async function stampPdf({ files, fields, signal }: ToolJob, kind: 'numbered' | 'watermarked') {
  const file = files.pdf[0];
  const pdf = await loadEditablePdf(file, signal);
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const start = fields.start;
  const watermark = String(fields.text ?? '').trim();
  const position = typeof fields.position === 'string' &&
    /^(top|bottom)-(left|center|right)$/.test(fields.position) ? fields.position : 'bottom-center';
  const margin = typeof fields.margin === 'string' && fields.margin in MARGIN_PRESETS ? fields.margin : 'standard';
  if (kind === 'numbered' && (typeof start !== 'number' || !Number.isInteger(start) || start < 1 || start > 999999)) {
    throw new ToolError('Enter a starting number from 1 to 999,999.');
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
    drawStamp(page, font, kind === 'numbered' ? String(Number(start) + index) : watermark, kind, position, margin);
  }
  const results: ToolResult[] = [];
  if (kind === 'numbered') {
    const first = Number(start);
    addResult(results, await savePdf(pdf, `${pdfStem(file.name)}-numbered.pdf`, signal));
    results[0].note = `Numbered ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}, ${first}–${first + pages.length - 1}.`;
  } else {
    addResult(results, await savePdf(pdf, `${pdfStem(file.name)}-watermarked.pdf`, signal));
    const shown = watermark.length > 60 ? `${watermark.slice(0, 60)}…` : watermark;
    results[0].note = `Stamped with “${shown}” on all ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}.`;
  }
  return results;
}
