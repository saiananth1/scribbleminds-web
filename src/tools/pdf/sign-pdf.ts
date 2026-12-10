import { StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { ToolError, type ToolJob, type ToolResult } from '../types';
import { loadEditablePdf, savePdf, visibleBox } from './edit-pdf';
import { addResult, pdfStem } from './pdf-files';

export type SignMode = 'typed' | 'drawn';
export type SignStyle = 'classic' | 'handwritten' | 'bold';
export type SignColor = 'black' | 'blue' | 'red';

const styleFonts = {
  classic: StandardFonts.HelveticaOblique,
  handwritten: StandardFonts.TimesRomanItalic,
  bold: StandardFonts.CourierOblique,
} as const;

const signColors = {
  black: rgb(0, 0, 0),
  blue: rgb(0x22 / 255, 0x51 / 255, 0xff / 255),
  red: rgb(0xd5 / 255, 0x1f / 255, 0x31 / 255),
} as const;

const metaColor = rgb(0.2, 0.2, 0.2);
const margin = 8;

function fieldText(fields: ToolJob['fields'], id: string): string {
  const value = fields[id];
  return typeof value === 'string' ? value : '';
}

function fieldNumber(fields: ToolJob['fields'], id: string): number | undefined {
  const value = fields[id];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

function parseMode(fields: ToolJob['fields']): SignMode {
  return fieldText(fields, 'mode') === 'drawn' ? 'drawn' : 'typed';
}

function parseStyle(fields: ToolJob['fields']): SignStyle {
  const value = fieldText(fields, 'style');
  return value === 'handwritten' || value === 'bold' ? value : 'classic';
}

function parseColor(fields: ToolJob['fields']): SignColor {
  const value = fieldText(fields, 'color');
  return value === 'blue' || value === 'red' ? value : 'black';
}

function parseFraction(value: number | undefined): number | undefined {
  return value === undefined || !Number.isFinite(value) || value < 0 || value > 1 ? undefined : value;
}

function parseScale(fields: ToolJob['fields']): number | undefined {
  const value = fieldNumber(fields, 'scale');
  return value === undefined || !Number.isFinite(value) || value <= 0 || value > 400 ? undefined : value;
}

function pngBytes(dataUrl: string): Uint8Array {
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) throw new ToolError('The drawn signature could not be read. Draw again or switch to a typed name.');
  const binary = atob(match[1]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  if (!bytes.length) throw new ToolError('The drawn signature is empty. Draw again or switch to a typed name.');
  return bytes;
}

function fitTypedSize(font: PDFFont, name: string, boxWidth: number, scale: number): number {
  const unit = font.widthOfTextAtSize(name, 1);
  const full = Math.min(28, (boxWidth * 0.9) / Math.max(1, unit));
  return full * scale;
}

function stampTyped(page: PDFPage, font: PDFFont, labelFont: PDFFont, name: string, date: string,
  box: { x: number; y: number; width: number; height: number },
  anchor: { left: number; top: number; scale: number }, colorName: SignColor) {
  const color = signColors[colorName];
  const size = fitTypedSize(font, name, box.width, anchor.scale);
  if (size < 8) throw new ToolError('Name too long for this page — shorten it or pick another page.');
  const textWidth = font.widthOfTextAtSize(name, size);
  let left = box.x + anchor.left * box.width;
  left = Math.min(Math.max(left, box.x + margin), box.x + box.width - margin - textWidth);
  const blockHeight = size + size * 0.22 + 14;
  let top = box.y + box.height - anchor.top * box.height;
  top = Math.min(top, box.y + box.height - margin);
  if (top - blockHeight < box.y + margin) top = box.y + margin + blockHeight;
  const baseline = top - size;
  const ruleY = baseline - size * 0.22;
  page.drawLine({
    start: { x: left - 4, y: ruleY },
    end: { x: left + textWidth + 20, y: ruleY },
    thickness: 1,
    color,
  });
  page.drawText(name, { x: left, y: baseline, size, font, color });
  page.drawText(`Signed by ${name} on ${date}`, { x: left, y: ruleY - 14, size: 9, font: labelFont, color: metaColor });
}

async function stampDrawn(page: PDFPage, labelFont: PDFFont, drawing: string, date: string,
  box: { x: number; y: number; width: number; height: number },
  anchor: { left: number; top: number; scale: number }, signal: AbortSignal) {
  const image = await page.doc.embedPng(pngBytes(drawing));
  signal.throwIfAborted();
  const aspect = image.width / Math.max(1, image.height);
  let width = Math.min(box.width * 0.45, 220) * anchor.scale;
  let height = width / Math.max(0.2, aspect);
  const maxHeight = box.height * 0.3;
  if (height > maxHeight) {
    height = maxHeight;
    width = height * Math.max(0.2, aspect);
  }
  if (width < 24 || height < 12) throw new ToolError('The drawn signature is too small to place. Draw larger strokes and try again.');
  let left = box.x + anchor.left * box.width;
  left = Math.min(Math.max(left, box.x + margin), box.x + box.width - margin - width);
  let top = box.y + box.height - anchor.top * box.height;
  top = Math.min(top, box.y + box.height - margin);
  if (top - height - 16 < box.y + margin) top = box.y + margin + height + 16;
  page.drawImage(image, { x: left, y: top - height, width, height });
  page.drawText(`Signed on ${date}`, { x: left, y: top - height - 14, size: 9, font: labelFont, color: metaColor });
}

export async function signPdf({ files, fields, signal }: ToolJob): Promise<ToolResult[]> {
  const file = files.pdf[0];
  const mode = parseMode(fields);
  const name = fieldText(fields, 'name').trim();
  const drawing = fieldText(fields, 'drawing');
  if (mode === 'typed') {
    if (!name || name.length > 80 || /[\p{C}]/u.test(name)) {
      throw new ToolError('Enter your name as you want it to appear, up to 80 characters.');
    }
  } else if (!drawing) {
    throw new ToolError('Draw your signature in the pad before signing.');
  }
  const pdf = await loadEditablePdf(file, signal);
  const pages = pdf.getPages();
  if (!pages.length) throw new ToolError('Choose a PDF with at least one page.');
  const requested = fieldNumber(fields, 'page');
  const target = requested === undefined ? pages.length - 1 : Math.trunc(requested) - 1;
  if (requested !== undefined && (!Number.isInteger(requested) || target < 0 || target >= pages.length)) {
    throw new ToolError(`Choose a page from 1 to ${pages.length}.`);
  }
  const page = pages[target];
  const style = parseStyle(fields);
  const color = parseColor(fields);
  const font = await pdf.embedFont(styleFonts[style]);
  const labelFont = await pdf.embedFont(StandardFonts.Helvetica);
  if (mode === 'typed') {
    try {
      font.encodeText(name);
    } catch {
      throw new ToolError('Some characters are unavailable in the signature font. Use Latin text and common punctuation.');
    }
  }
  const box = visibleBox(page);
  const date = new Date().toISOString().slice(0, 10);
  const x = parseFraction(fieldNumber(fields, 'x')) ?? 40 / Math.max(80, box.width);
  const y = parseFraction(fieldNumber(fields, 'y')) ?? 0.72;
  const scalePercent = parseScale(fields) ?? 100;
  const anchor = { left: x, top: y, scale: scalePercent / 100 };
  if (mode === 'typed' && fieldNumber(fields, 'x') === undefined
    && fieldNumber(fields, 'y') === undefined && fieldNumber(fields, 'scale') === undefined
    && fieldNumber(fields, 'page') === undefined) {
    // Untouched defaults reproduce the original bottom-left stamp on the last page.
    const signature = name;
    const meta = `Signed by ${name} on ${date}`;
    const size = Math.min(28, (box.width * 0.7) / Math.max(1, font.widthOfTextAtSize(signature, 1)));
    page.drawLine({
      start: { x: box.x + 36, y: box.y + 64 },
      end: { x: box.x + Math.min(box.width - 36, 36 + font.widthOfTextAtSize(signature, size) + 24), y: box.y + 64 },
      thickness: 1,
      color: signColors[color],
    });
    page.drawText(signature, { x: box.x + 40, y: box.y + 70, size, font, color: signColors[color] });
    page.drawText(meta, { x: box.x + 40, y: box.y + 48, size: 9, font: labelFont, color: metaColor });
  } else if (mode === 'typed') {
    stampTyped(page, font, labelFont, name, date, box, anchor, color);
  } else {
    await stampDrawn(page, labelFont, drawing, date, box, anchor, signal);
  }
  signal.throwIfAborted();
  const results: ToolResult[] = [];
  addResult(results, await savePdf(pdf, `${pdfStem(file.name)}-signed.pdf`, signal));
  return results;
}
