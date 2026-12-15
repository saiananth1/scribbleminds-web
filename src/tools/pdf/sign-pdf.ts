import { signatureLayout, styleFonts } from './sign-layout';
import { StandardFonts, rgb, popGraphicsState } from 'pdf-lib';
import { ToolError, type ToolJob, type ToolResult } from '../types';
import { loadEditablePdf, savePdf, beginVisiblePage } from './edit-pdf';
import { addResult, pdfStem } from './pdf-files';

export type SignMode = 'typed' | 'drawn';
export type SignStyle = 'classic' | 'handwritten' | 'bold';
export type SignColor = 'black' | 'blue' | 'red';

const signColors = {
  black: rgb(0, 0, 0),
  blue: rgb(0x22 / 255, 0x51 / 255, 0xff / 255),
  red: rgb(0xd5 / 255, 0x1f / 255, 0x31 / 255),
} as const;

const metaColor = rgb(0.2, 0.2, 0.2);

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
  const box = beginVisiblePage(page);
  const x = parseFraction(fieldNumber(fields, 'x')) ?? 40 / Math.max(80, box.width);
  const y = parseFraction(fieldNumber(fields, 'y')) ?? 1 - 98 / Math.max(120, box.height);
  const scale = (parseScale(fields) ?? 100) / 100;
  const image = mode === 'drawn' ? await pdf.embedPng(pngBytes(drawing)) : undefined;
  const layout = signatureLayout(box, { x, y, scale }, name, style, image && image.width / image.height);
  const { left, size, markHeight, markWidth } = layout;
  if (!image && size < 8) throw new ToolError('Name too long for this page — shorten it or pick another page.');
  if (image && (markWidth < 24 || markHeight < 12)) {
    throw new ToolError('The drawn signature is too small to place. Draw larger strokes and try again.');
  }
  const top = box.height - layout.top;
  if (image) {
    page.drawImage(image, { x: left, y: top - markHeight, width: markWidth, height: markHeight });
  } else {
    page.drawText(name, { x: left + layout.offset, y: top - size, size, font, color: signColors[color] });
    page.drawLine({
      start: { x: left, y: top - markHeight },
      end: { x: left + layout.ruleWidth, y: top - markHeight },
      thickness: Math.min(1, size / 5), color: signColors[color],
    });
  }
  page.drawText(layout.label, {
    x: left, y: top - layout.labelBaseline, size: layout.labelSize, font: labelFont, color: metaColor,
  });
  page.pushOperators(popGraphicsState());
  signal.throwIfAborted();
  const results: ToolResult[] = [];
  addResult(results, await savePdf(pdf, `${pdfStem(file.name)}-signed.pdf`, signal));
  return results;
}
