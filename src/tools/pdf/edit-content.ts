import { editTextLayout, imageLayout, fitRegion } from './page-layout';
import { popGraphicsState, rgb, StandardFonts, type PDFFont } from 'pdf-lib';
import { ToolError, type ToolResult } from '../types';
import { loadEditablePdf, savePdf, beginVisiblePage } from './edit-pdf';
import { addResult, pdfStem } from './pdf-files';

export const editContentLimits = {
  bytes: 10 * 1024 * 1024,
  pages: 100,
  objects: 100,
  textLength: 200,
  minSize: 8,
  maxSize: 72,
  imageBytes: 5 * 1024 * 1024,
} as const;

export type EditColor = 'black' | 'blue' | 'red' | 'white';
export type EditFont = 'helvetica' | 'helvetica-bold' | 'times' | 'courier';

export interface TextEdit {
  kind: 'text';
  page: number;
  left: number;
  top: number;
  text: string;
  size: number;
  color: EditColor;
  font: EditFont;
}

export interface CoverEdit {
  kind: 'cover';
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ImageEdit {
  kind: 'image';
  page: number;
  left: number;
  top: number;
  width: number;
  bytes: Uint8Array;
  mime: 'image/png' | 'image/jpeg';
}

export interface ShapeEdit {
  kind: 'rect' | 'line';
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
  color: EditColor;
  filled: boolean;
  vertical: boolean;
}

export type PageEditObject = TextEdit | CoverEdit | ImageEdit | ShapeEdit;

const inks = {
  black: rgb(0, 0, 0),
  blue: rgb(0x22 / 255, 0x51 / 255, 0xff / 255),
  red: rgb(0xd5 / 255, 0x1f / 255, 0x31 / 255),
  white: rgb(1, 1, 1),
} as const;

export const fonts: Record<EditFont, (typeof StandardFonts)[keyof typeof StandardFonts]> = {
  helvetica: StandardFonts.Helvetica,
  'helvetica-bold': StandardFonts.HelveticaBold,
  times: StandardFonts.TimesRoman,
  courier: StandardFonts.Courier,
};

function fraction(value: unknown, name: string) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new ToolError(`${name} is outside the page. Place it again.`);
  }
  return value;
}

function span(value: unknown, name: string) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 1) {
    throw new ToolError(`${name} has an invalid size. Resize it and try again.`);
  }
  return value;
}

function checkColor(color: unknown): EditColor {
  if (color === 'black' || color === 'blue' || color === 'red' || color === 'white') return color;
  throw new ToolError('Choose a supported colour for this item.');
}

function checkFont(font: unknown): EditFont {
  if (font === 'helvetica' || font === 'helvetica-bold' || font === 'times' || font === 'courier') return font;
  throw new ToolError('Choose a supported font for this text.');
}

/**
 * Browser-local content editing. New text, images, and shapes are drawn over
 * the page: original text is never reflowed or deleted, so a cover box hides
 * wording visually without removing it from the file. Permanent removal stays
 * with Redact PDF, and the workspace discloses this before saving.
 */
export async function applyEdits(file: File, objects: readonly PageEditObject[], signal: AbortSignal) {
  if (file.size > editContentLimits.bytes) throw new ToolError('Choose a PDF no larger than 10 MB.');
  if (!objects.length) throw new ToolError('Add at least one text box, cover, image, or shape before saving.');
  if (objects.length > editContentLimits.objects) {
    throw new ToolError(`Keep edits to ${editContentLimits.objects} items or fewer. Remove some items and try again.`);
  }
  const pdf = await loadEditablePdf(file, signal);
  const pageCount = pdf.getPageCount();
  if (pageCount > editContentLimits.pages) {
    throw new ToolError(`Use a PDF with no more than ${editContentLimits.pages} pages.`);
  }
  const embedded = new Map<EditFont, PDFFont>();
  const embed = async (font: EditFont) => {
    const cached = embedded.get(font);
    if (cached) return cached;
    const face = await pdf.embedFont(fonts[font]);
    embedded.set(font, face);
    return face;
  };

  for (const [position, object] of objects.entries()) {
    signal.throwIfAborted();
    const label = `Item ${position + 1}`;
    if (!Number.isInteger(object.page) || object.page < 1 || object.page > pageCount) {
      throw new ToolError(`${label} is on a missing page. Place it again.`);
    }
    const page = pdf.getPage(object.page - 1);
    const box = beginVisiblePage(page);
    if (object.kind === 'text') {
      const text = object.text.trim();
      if (!text) throw new ToolError(`${label} has no text. Type the wording you want to add.`);
      if (text.length > editContentLimits.textLength) {
        throw new ToolError(`${label} is too long. Keep text to ${editContentLimits.textLength} characters.`);
      }
      if (!Number.isFinite(object.size) || object.size < editContentLimits.minSize || object.size > editContentLimits.maxSize) {
        throw new ToolError(`${label} has an invalid size. Choose ${editContentLimits.minSize} to ${editContentLimits.maxSize} points.`);
      }
      const font = await embed(checkFont(object.font));
      try {
        font.encodeText(text);
      } catch {
        throw new ToolError(`${label} uses characters outside the Latin font. Use Latin text and common punctuation.`);
      }
      const left = fraction(object.left, label);
      const top = fraction(object.top, label);
      const layout = editTextLayout(box, text, fonts[object.font], object.size);
      const fitted = fitRegion({ left, top, ...layout });
      page.drawText(text, {
        x: fitted.left * box.width + layout.size * 0.1,
        y: box.height - fitted.top * box.height - layout.size,
        size: layout.size,
        font,
        color: inks[checkColor(object.color)],
      });
    } else if (object.kind === 'cover') {
      const { left, top, width, height } = fitRegion({
        left: fraction(object.left, label), top: fraction(object.top, label),
        width: span(object.width, label), height: span(object.height, label),
      });
      page.drawRectangle({
        x: box.x + left * box.width,
        y: box.y + box.height - (top + height) * box.height,
        width: width * box.width,
        height: height * box.height,
        color: rgb(1, 1, 1),
      });
    } else if (object.kind === 'image') {
      if (!(object.bytes instanceof Uint8Array) || !object.bytes.length) {
        throw new ToolError(`${label} lost its image data. Choose the image again.`);
      }
      if (object.bytes.length > editContentLimits.imageBytes) {
        throw new ToolError(`${label} is larger than 5 MB. Choose a smaller PNG or JPEG image.`);
      }
      const left = fraction(object.left, label);
      const top = fraction(object.top, label);
      const width = span(object.width, label);
      let image;
      try {
        image = object.mime === 'image/png'
          ? await pdf.embedPng(object.bytes)
          : await pdf.embedJpg(object.bytes);
      } catch {
        throw new ToolError(`${label} could not be read as a PNG or JPEG image. Choose another file.`);
      }
      signal.throwIfAborted();
      const fitted = fitRegion({ left, top, ...imageLayout(box, width, image.width / image.height) });
      const widthPt = fitted.width * box.width;
      const heightPt = fitted.height * box.height;
      page.drawImage(image, {
        x: fitted.left * box.width,
        y: box.height - fitted.top * box.height - heightPt,
        width: widthPt,
        height: heightPt,
      });
    } else {
      const { left, top, width, height } = fitRegion({
        left: fraction(object.left, label), top: fraction(object.top, label),
        width: span(object.width, label), height: span(object.height, label),
      });
      const color = inks[checkColor(object.color)];
      if (object.kind === 'rect') {
        const borderWidth = object.filled ? 0 : Math.min(2, width * box.width / 2, height * box.height / 2);
        page.drawRectangle({
          x: left * box.width + borderWidth / 2,
          y: box.height - (top + height) * box.height + borderWidth / 2,
          width: width * box.width - borderWidth,
          height: height * box.height - borderWidth,
          ...(object.filled ? { color } : { borderColor: color, borderWidth }),
        });
      } else {
        const lengthPt = (object.vertical ? height * box.height : width * box.width);
        const cx = box.x + (left + width / 2) * box.width;
        const cy = box.y + box.height - (top + height / 2) * box.height;
        const half = lengthPt / 2;
        page.drawLine({
          start: object.vertical ? { x: cx, y: cy - half } : { x: cx - half, y: cy },
          end: object.vertical ? { x: cx, y: cy + half } : { x: cx + half, y: cy },
          thickness: Math.min(3, object.vertical ? width * box.width : height * box.height),
          color,
        });
      }
    }
    page.pushOperators(popGraphicsState());
  }

  signal.throwIfAborted();
  const results: ToolResult[] = [];
  addResult(results, await savePdf(pdf, `${pdfStem(file.name)}-edited.pdf`, signal));
  return results;
}
