import { rgb, StandardFonts, type PDFPage } from 'pdf-lib';
import { ToolError, type ToolResult } from '../types';
import { loadEditablePdf, savePdf, visibleBox } from './edit-pdf';
import { addResult, pdfStem } from './pdf-files';

export const annotateLimits = {
  bytes: 10 * 1024 * 1024,
  pages: 100,
  objects: 200,
  noteLength: 500,
  minSize: 1,
  maxSize: 12,
  maxPoints: 2000,
} as const;

export type AnnotationColor = 'yellow' | 'black' | 'blue' | 'red';

export interface HighlightAnnotation {
  kind: 'highlight';
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
  color: AnnotationColor;
}

export interface InkAnnotation {
  kind: 'ink';
  page: number;
  points: readonly { x: number; y: number }[];
  color: AnnotationColor;
  size: number;
}

export interface NoteAnnotation {
  kind: 'note';
  page: number;
  left: number;
  top: number;
  width: number;
  text: string;
  color: AnnotationColor;
}

export interface ShapeAnnotation {
  kind: 'shape';
  shape: 'rect' | 'ellipse' | 'arrow';
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
  color: AnnotationColor;
  filled: boolean;
}

export type PageAnnotation = HighlightAnnotation | InkAnnotation | NoteAnnotation | ShapeAnnotation;

const inks = {
  yellow: rgb(1, 0.9, 0.35),
  black: rgb(0, 0, 0),
  blue: rgb(0x22 / 255, 0x51 / 255, 0xff / 255),
  red: rgb(0xd5 / 255, 0x1f / 255, 0x31 / 255),
} as const;

const noteFill = rgb(1, 0.98, 0.8);

function checkColor(color: unknown): AnnotationColor {
  if (color === 'yellow' || color === 'black' || color === 'blue' || color === 'red') return color;
  throw new ToolError('Choose a supported colour for this annotation.');
}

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

/** Greedy word wrap using real font metrics so note text never overflows its box. */
function wrapLines(
  font: { widthOfTextAtSize(text: string, size: number): number },
  text: string,
  size: number,
  maxWidth: number,
) {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    lines.push(current);
  }
  return lines;
}

function drawHighlight(page: PDFPage, object: HighlightAnnotation, box: { x: number; y: number; width: number; height: number }) {
  const left = fraction(object.left, 'Highlight');
  const top = fraction(object.top, 'Highlight');
  const width = span(object.width, 'Highlight');
  const height = span(object.height, 'Highlight');
  page.drawRectangle({
    x: box.x + left * box.width,
    y: box.y + box.height - (top + height) * box.height,
    width: width * box.width,
    height: height * box.height,
    color: inks[checkColor(object.color)],
    opacity: 0.45,
    borderWidth: 0,
  });
}

function drawInk(page: PDFPage, object: InkAnnotation, box: { x: number; y: number; width: number; height: number }, label: string) {
  if (!Array.isArray(object.points) || object.points.length < 2) {
    throw new ToolError(`${label} needs at least two points. Draw the stroke again.`);
  }
  if (object.points.length > annotateLimits.maxPoints) {
    throw new ToolError(`${label} has too many points. Draw a shorter stroke.`);
  }
  if (!Number.isFinite(object.size) || object.size < annotateLimits.minSize || object.size > annotateLimits.maxSize) {
    throw new ToolError(`${label} has an invalid stroke width.`);
  }
  const color = inks[checkColor(object.color)];
  const pts = object.points.map((point) => ({
    x: box.x + fraction(point.x, label) * box.width,
    y: box.y + box.height - fraction(point.y, label) * box.height,
  }));
  for (let index = 1; index < pts.length; index += 1) {
    page.drawLine({ start: pts[index - 1], end: pts[index], thickness: object.size, color, opacity: 0.9 });
  }
  for (const point of [pts[0], pts[pts.length - 1]]) {
    page.drawCircle({ x: point.x, y: point.y, size: object.size / 2, color, opacity: 0.9, borderWidth: 0 });
  }
}

function drawNote(
  page: PDFPage,
  font: { widthOfTextAtSize(text: string, size: number): number; encodeText?: (text: string) => void },
  helvetica: { widthOfTextAtSize(text: string, size: number): number },
  object: NoteAnnotation,
  box: { x: number; y: number; width: number; height: number },
  label: string,
) {
  const text = object.text.trim();
  if (!text) throw new ToolError(`${label} has no text. Type the note wording first.`);
  if (text.length > annotateLimits.noteLength) {
    throw new ToolError(`${label} is too long. Keep notes to ${annotateLimits.noteLength} characters.`);
  }
  try {
    font.encodeText?.(text);
  } catch {
    throw new ToolError(`${label} uses characters outside the Latin font. Use Latin text and common punctuation.`);
  }
  const left = fraction(object.left, label);
  const top = fraction(object.top, label);
  const width = span(object.width, label);
  void helvetica;
  const size = 11;
  const pad = 6;
  const x = box.x + left * box.width;
  const widthPt = width * box.width;
  const lines = wrapLines(font, text, size, Math.max(20, widthPt - pad * 2));
  const lineHeight = size * 1.35;
  const heightPt = lines.length * lineHeight + pad * 2;
  const topPt = box.y + box.height - top * box.height;
  page.drawRectangle({
    x,
    y: topPt - heightPt,
    width: widthPt,
    height: heightPt,
    color: noteFill,
    borderColor: inks[checkColor(object.color) === 'yellow' ? 'black' : object.color],
    borderWidth: 1.5,
  });
  lines.forEach((line, index) => {
    page.drawText(line, {
      x: x + pad,
      y: topPt - pad - size - index * lineHeight,
      size,
      font: font as never,
      color: inks.black,
    });
  });
}

function drawShape(page: PDFPage, object: ShapeAnnotation, box: { x: number; y: number; width: number; height: number }, label: string) {
  const left = fraction(object.left, label);
  const top = fraction(object.top, label);
  const width = span(object.width, label);
  const height = span(object.height, label);
  const color = inks[checkColor(object.color)];
  const x = box.x + left * box.width;
  const y = box.y + box.height - (top + height) * box.height;
  const w = width * box.width;
  const h = height * box.height;
  if (object.shape === 'rect') {
    page.drawRectangle({
      x, y, width: w, height: h,
      ...(object.filled ? { color } : { borderColor: color, borderWidth: 2.5 }),
    });
  } else if (object.shape === 'ellipse') {
    page.drawEllipse({
      x: x + w / 2, y: y + h / 2, xScale: w / 2, yScale: h / 2,
      ...(object.filled ? { color } : { borderColor: color, borderWidth: 2.5 }),
    });
  } else if (object.shape === 'arrow') {
    const vertical = h >= w;
    const start = vertical ? { x: x + w / 2, y: y + h } : { x, y: y + h / 2 };
    const end = vertical ? { x: x + w / 2, y } : { x: x + w, y: y + h / 2 };
    page.drawLine({ start, end, thickness: 3, color });
    const head = Math.min(14, (vertical ? h : w) / 3, 24);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    const spread = 0.45;
    for (const side of [-1, 1]) {
      const angle = Math.atan2(uy, ux) + Math.PI + side * spread;
      page.drawLine({
        start: end,
        end: { x: end.x + Math.cos(angle) * head, y: end.y + Math.sin(angle) * head },
        thickness: 3,
        color,
      });
    }
  } else {
    throw new ToolError(`${label} has an unknown shape. Place it again.`);
  }
}

/**
 * Browser-local annotation export. Highlights, ink strokes, notes, and
 * shapes are drawn as page content, so their appearance always travels with
 * the file. The flatten option reuses Flatten tool behaviour: standard form
 * fields are flattened into the page so completed entries stay permanent
 * alongside the new annotations.
 */
export async function applyAnnotations(
  file: File,
  objects: readonly PageAnnotation[],
  signal: AbortSignal,
  options: { flatten?: boolean } = {},
) {
  if (file.size > annotateLimits.bytes) throw new ToolError('Choose a PDF no larger than 10 MB.');
  if (!objects.length) throw new ToolError('Add at least one highlight, drawing, note, or shape before saving.');
  if (objects.length > annotateLimits.objects) {
    throw new ToolError(`Keep annotations to ${annotateLimits.objects} items or fewer. Delete some and try again.`);
  }
  const pdf = await loadEditablePdf(file, signal);
  const pageCount = pdf.getPageCount();
  if (pageCount > annotateLimits.pages) {
    throw new ToolError(`Use a PDF with no more than ${annotateLimits.pages} pages.`);
  }
  const font = await pdf.embedFont(StandardFonts.Helvetica);

  for (const [position, object] of objects.entries()) {
    signal.throwIfAborted();
    const label = `Annotation ${position + 1}`;
    if (!Number.isInteger(object.page) || object.page < 1 || object.page > pageCount) {
      throw new ToolError(`${label} is on a missing page. Place it again.`);
    }
    const page = pdf.getPage(object.page - 1);
    const box = visibleBox(page);
    if (object.kind === 'highlight') drawHighlight(page, object, box);
    else if (object.kind === 'ink') drawInk(page, object, box, label);
    else if (object.kind === 'note') drawNote(page, font, font, object, box, label);
    else drawShape(page, object, box, label);
  }

  let flattenedForms = 0;
  if (options.flatten) {
    signal.throwIfAborted();
    // Same behaviour as the Flatten tool's form mode: make standard field
    // appearances permanent. Signature, hidden, or appearance-less fields
    // stay interactive rather than blocking the annotated export.
    try {
      const form = pdf.getForm();
      const entries = form.getFields();
      const { AnnotationFlags, PDFSignature } = await import('pdf-lib');
      const blocked = entries.some((entry) =>
        entry instanceof PDFSignature || entry.acroField.getWidgets().some((widget) =>
          [AnnotationFlags.Invisible, AnnotationFlags.Hidden, AnnotationFlags.NoView]
            .some((flag) => widget.hasFlag(flag)),
        ),
      );
      if (!blocked && entries.length) {
        form.flatten({ updateFieldAppearances: false });
        flattenedForms = entries.length;
      }
    } catch {
      // Fall through: annotations are page content and survive regardless.
    }
  }

  signal.throwIfAborted();
  const results: ToolResult[] = [];
  const saved = await savePdf(pdf, `${pdfStem(file.name)}-annotated.pdf`, signal);
  if (options.flatten) {
    saved.note = flattenedForms
      ? `${objects.length} ${objects.length === 1 ? 'annotation' : 'annotations'} · ${flattenedForms} form ${flattenedForms === 1 ? 'field' : 'fields'} flattened`
      : `${objects.length} ${objects.length === 1 ? 'annotation' : 'annotations'} · no form fields to flatten`;
  }
  addResult(results, saved);
  return results;
}
