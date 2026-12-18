import { fitRegion, noteLayout, stampLayout, textUnits, wrapText } from './page-layout';
import {
  degrees,
  concatTransformationMatrix,
  PDFDocument,
  popGraphicsState,
  rgb,
  StandardFonts,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import { ToolError, type ToolResult } from '../types';
import { beginVisiblePage, loadEditablePdf, savePdf, visibleBox } from './edit-pdf';
import { addResult, pdfStem } from './pdf-files';
import { normalizeRotation, type CropMargins } from './page-state';

export const annotateLimits = {
  bytes: 10 * 1024 * 1024,
  pages: 100,
  objects: 200,
  noteLength: 500,
  minSize: 1,
  maxSize: 24,
  minFontSize: 8,
  maxFontSize: 72,
  maxPoints: 2000,
  imageBytes: 5 * 1024 * 1024,
} as const;

export type AnnotationColor = 'yellow' | 'black' | 'blue' | 'red' | `#${string}`;
export type MarkupStyle = 'highlight' | 'underline' | 'strikethrough' | 'squiggle';
export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'arrow' | 'checkmark' | 'cross';
export type TextFontFamily = 'helvetica' | 'times' | 'courier';
export type TextAlign = 'left' | 'center' | 'right';

export interface HighlightAnnotation {
  angle?: number;
  kind: 'highlight';
  style?: MarkupStyle;
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
  color: AnnotationColor;
  size?: number;
  opacity?: number;
  text?: string;
}

export interface InkAnnotation {
  kind: 'ink';
  page: number;
  points: readonly { x: number; y: number }[];
  color: AnnotationColor;
  size: number;
  opacity?: number;
  highlighter?: boolean;
}

export interface NoteAnnotation {
  angle?: number;
  kind: 'note';
  page: number;
  left: number;
  top: number;
  width: number;
  height?: number;
  text: string;
  color: AnnotationColor;
  opacity?: number;
}

export interface TextAnnotation {
  angle?: number;
  kind: 'text';
  page: number;
  left: number;
  top: number;
  width: number;
  height?: number;
  text: string;
  color: AnnotationColor;
  fillColor?: AnnotationColor | 'none';
  font?: TextFontFamily;
  bold?: boolean;
  fontSize?: number;
  align?: TextAlign;
  opacity?: number;
}

export interface ShapeAnnotation {
  angle?: number;
  kind: 'shape';
  shape: ShapeKind;
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
  color: AnnotationColor;
  fillColor?: AnnotationColor | 'none';
  strokeWidth?: number;
  opacity?: number;
  filled: boolean;
  text?: string;
}

export interface ImageAnnotation {
  angle?: number;
  kind: 'image';
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
  bytes: Uint8Array;
  mime: 'image/png' | 'image/jpeg';
  opacity?: number;
}

export interface RedactAnnotation {
  kind: 'redact';
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
  color?: AnnotationColor;
}

export interface PagePlanItem {
  /** One-based source page in the original file, or null for an inserted blank page. */
  source: number | null;
  /** Clockwise rotation delta in degrees (0, 90, 180, 270). */
  rotation: number;
  /** Blank page dimensions in PDF points (when source === null). */
  width?: number;
  height?: number;
  crop?: CropMargins;
}

export interface WatermarkOptions {
  text: string;
  color: AnnotationColor;
  opacity: number;
}

export type PageAnnotation =
  | HighlightAnnotation
  | InkAnnotation
  | NoteAnnotation
  | TextAnnotation
  | ShapeAnnotation
  | ImageAnnotation
  | RedactAnnotation;

const namedInks: Record<'yellow' | 'black' | 'blue' | 'red', ReturnType<typeof rgb>> = {
  yellow: rgb(1, 0.9, 0.35),
  black: rgb(0, 0, 0),
  blue: rgb(0x22 / 255, 0x51 / 255, 0xff / 255),
  red: rgb(0xd5 / 255, 0x1f / 255, 0x31 / 255),
};

// Choose the higher-contrast ink against the selected note background.
export function noteTextColor(color: AnnotationColor): 'black' | '#ffffff' {
  const { red, green, blue } = resolveRgb(color);
  const linear = (c: number) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const luminance = 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
  return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? 'black' : '#ffffff';
}

function resolveRgb(color: unknown): ReturnType<typeof rgb> {
  if (color === 'yellow' || color === 'black' || color === 'blue' || color === 'red') {
    return namedInks[color];
  }
  if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) {
    const r = parseInt(color.slice(1, 3), 16) / 255;
    const g = parseInt(color.slice(3, 5), 16) / 255;
    const b = parseInt(color.slice(5, 7), 16) / 255;
    return rgb(r, g, b);
  }
  throw new ToolError('Choose a supported colour for this annotation.');
}

function isLightHex(color: AnnotationColor) {
  if (color === 'yellow') return true;
  if (color === 'black' || color === 'blue' || color === 'red') return false;
  if (/^#[0-9a-f]{6}$/i.test(color)) {
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    return 0.299 * r + 0.587 * g + 0.114 * b > 170;
  }
  return false;
}

function clampOpacity(value: unknown, fallback: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0.1, value));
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

export function standardFontFor(family: TextFontFamily = 'helvetica', bold = false): StandardFonts {
  if (family === 'times') return bold ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman;
  if (family === 'courier') return bold ? StandardFonts.CourierBold : StandardFonts.Courier;
  return bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica;
}

function validateBoxText(font: PDFFont, raw: string, label: string, required: boolean) {
  const text = raw.replace(/\r\n?/g, '\n');
  if (!text.trim()) {
    if (required) throw new ToolError(`${label} has no text. Type the note wording first.`);
    return '';
  }
  if (text.trim().length > annotateLimits.noteLength) {
    throw new ToolError(`${label} is too long. Keep notes to ${annotateLimits.noteLength} characters.`);
  }
  for (const line of text.split('\n')) {
    if (!line) continue;
    try {
      font.encodeText(line);
    } catch {
      throw new ToolError(`${label} uses characters outside the Latin font. Use Latin text and common punctuation.`);
    }
  }
  return text.trim();
}

function drawBoxText(
  page: PDFPage,
  font: PDFFont,
  text: string,
  rect: { left: number; top: number; width: number },
  box: { x: number; y: number; width: number; height: number },
  color: ReturnType<typeof rgb>,
  opacity = 1,
) {
  const { size, pad, lines, lineHeight } = noteLayout(box, rect.width, text);
  const x = box.x + rect.left * box.width;
  const topPt = box.y + box.height - rect.top * box.height;
  lines.forEach((line, index) => {
    if (!line) return;
    page.drawText(line, {
      x: x + pad,
      y: topPt - pad - size - index * lineHeight,
      size,
      font,
      color,
      opacity,
    });
  });
}

function drawHighlight(
  page: PDFPage,
  font: PDFFont,
  object: HighlightAnnotation,
  box: { x: number; y: number; width: number; height: number },
  label: string,
) {
  const style: MarkupStyle = object.style ?? 'highlight';
  const text = validateBoxText(font, object.text ?? '', label, false);
  const width = span(object.width, 'Highlight');
  const requestedHeight = span(object.height, 'Highlight');
  const height = text ? Math.max(requestedHeight, noteLayout(box, width, text).height) : requestedHeight;
  const region = fitRegion({
    left: fraction(object.left, 'Highlight'),
    top: fraction(object.top, 'Highlight'),
    width,
    height,
  });
  const x = box.x + region.left * box.width;
  const y = box.y + box.height - (region.top + region.height) * box.height;
  const w = region.width * box.width;
  const h = region.height * box.height;
  const color = resolveRgb(object.color);

  if (style === 'highlight') {
    const opacity = clampOpacity(object.opacity, 0.45);
    page.drawRectangle({ x, y, width: w, height: h, color, opacity, borderWidth: 0 });
  } else {
    const opacity = clampOpacity(object.opacity, 0.95);
    const thickness = Math.min(Math.max(1, object.size ?? 2), Math.max(1.5, h / 2));
    if (style === 'underline') {
      page.drawLine({
        start: { x, y: y + thickness / 2 },
        end: { x: x + w, y: y + thickness / 2 },
        thickness,
        color,
        opacity,
      });
    } else if (style === 'strikethrough') {
      const midY = y + h / 2;
      page.drawLine({ start: { x, y: midY }, end: { x: x + w, y: midY }, thickness, color, opacity });
    } else {
      // Squiggle: crisp vector wave along bottom edge.
      const amp = Math.min(2.5, Math.max(1.2, h * 0.16));
      const step = Math.max(4, amp * 2.2);
      const baseY = y + amp + thickness / 2;
      let prevX = x;
      let prevY = baseY;
      let up = true;
      for (let curX = x + step; curX <= x + w + 0.5; curX += step) {
        const nextX = Math.min(x + w, curX);
        const nextY = baseY + (up ? amp : -amp);
        page.drawLine({
          start: { x: prevX, y: prevY },
          end: { x: nextX, y: nextY },
          thickness: Math.min(thickness, 2),
          color,
          opacity,
        });
        prevX = nextX;
        prevY = nextY;
        up = !up;
      }
    }
  }
  if (text) drawBoxText(page, font, text, region, box, namedInks.black);
}

function drawInk(
  page: PDFPage,
  object: InkAnnotation,
  box: { x: number; y: number; width: number; height: number },
  label: string,
) {
  if (!Array.isArray(object.points) || object.points.length < 2) {
    throw new ToolError(`${label} needs at least two points. Draw the stroke again.`);
  }
  if (object.points.length > annotateLimits.maxPoints) {
    throw new ToolError(`${label} has too many points. Draw a shorter stroke.`);
  }
  if (!Number.isFinite(object.size) || object.size < annotateLimits.minSize || object.size > annotateLimits.maxSize) {
    throw new ToolError(`${label} has an invalid stroke width.`);
  }
  const color = resolveRgb(object.color);
  const opacity = clampOpacity(object.opacity, object.highlighter ? 0.4 : 0.9);
  const thickness = Math.min(object.size, box.width, box.height);
  const bound = (value: number, extent: number) =>
    Math.min(extent - thickness / 2, Math.max(thickness / 2, fraction(value, label) * extent));
  const pts = object.points.map((point) => ({
    x: box.x + bound(point.x, box.width),
    y: box.y + box.height - bound(point.y, box.height),
  }));
  for (let index = 1; index < pts.length; index += 1) {
    page.drawLine({ start: pts[index - 1], end: pts[index], thickness, color, opacity });
  }
  for (const point of [pts[0], pts[pts.length - 1]]) {
    page.drawCircle({ x: point.x, y: point.y, size: thickness / 2, color, opacity, borderWidth: 0 });
  }
}

function drawNote(
  page: PDFPage,
  font: PDFFont,
  object: NoteAnnotation,
  box: { x: number; y: number; width: number; height: number },
  label: string,
) {
  const text = validateBoxText(font, object.text, label, true);
  const width = span(object.width, label);
  const layout = noteLayout(box, width, text);
  const height = Math.max(layout.height, object.height ? span(object.height, label) : 0);
  const region = fitRegion({
    left: fraction(object.left, label),
    top: fraction(object.top, label),
    width,
    height,
  });
  const x = box.x + region.left * box.width;
  const widthPt = region.width * box.width;
  const heightPt = region.height * box.height;
  const borderWidth = Math.min(1.5, widthPt / 4, heightPt / 4);
  const topPt = box.y + box.height - region.top * box.height;
  const opacity = clampOpacity(object.opacity, 1);
  page.drawRectangle({
    x: x + borderWidth / 2,
    y: topPt - heightPt + borderWidth / 2,
    width: widthPt - borderWidth,
    height: heightPt - borderWidth,
    color: resolveRgb(object.color),
    opacity,
    borderColor: resolveRgb(noteTextColor(object.color)),
    borderOpacity: opacity * 0.2,
    borderWidth,
  });
  drawBoxText(page, font, text, region, box, resolveRgb(noteTextColor(object.color)), opacity);
}

export function annotationTextLayout(
  box: { width: number; height: number },
  width: number,
  text: string,
  face: StandardFonts,
  fontSize?: number,
) {
  const available = box.width * width;
  const pad = Math.min(6, available * 0.08, box.height * 0.08);
  const inner = Math.max(1, available - 2 * pad);
  const requestedSize = Math.min(
    annotateLimits.maxFontSize,
    Math.max(annotateLimits.minFontSize, Number(fontSize) || 14),
  );
  let size = Math.min(requestedSize, inner);
  const paragraphs = text.split('\n');
  const buildLines = (pt: number) =>
    paragraphs.flatMap((paragraph) => (paragraph ? wrapText(paragraph, inner, pt, face) : ['']));
  let lines = buildLines(size);
  while (lines.length * size * 1.35 + 2 * pad > box.height && size > 0.01) {
    size *= 0.9;
    lines = buildLines(size);
  }
  const lineHeight = size * 1.35;
  const minHeight = (lines.length * lineHeight + pad * 2) / box.height;
  return { pad, lines, size, lineHeight, minHeight };
}

function drawTextBox(
  page: PDFPage,
  font: PDFFont,
  face: StandardFonts,
  object: TextAnnotation,
  box: { x: number; y: number; width: number; height: number },
  label: string,
) {
  const text = validateBoxText(font, object.text, label, true);
  const width = span(object.width, label);
  const { pad, lines, size, lineHeight, minHeight } = annotationTextLayout(box, width, text, face, object.fontSize);
  const height = Math.max(minHeight, object.height ? span(object.height, label) : 0);
  const region = fitRegion({
    left: fraction(object.left, label),
    top: fraction(object.top, label),
    width,
    height,
  });
  const x = box.x + region.left * box.width;
  const widthPt = region.width * box.width;
  const heightPt = region.height * box.height;
  const topPt = box.y + box.height - region.top * box.height;
  const opacity = clampOpacity(object.opacity, 1);

  if (object.fillColor && object.fillColor !== 'none') {
    page.drawRectangle({
      x,
      y: topPt - heightPt,
      width: widthPt,
      height: heightPt,
      color: resolveRgb(object.fillColor),
      opacity,
      borderWidth: 0,
    });
  }

  const align = object.align ?? 'left';
  const color = resolveRgb(object.color);
  lines.forEach((line, index) => {
    if (!line) return;
    const lineW = textUnits(line, face) * size;
    const dx =
      align === 'center'
        ? Math.max(pad, (widthPt - lineW) / 2)
        : align === 'right'
          ? Math.max(pad, widthPt - pad - lineW)
          : pad;
    page.drawText(line, {
      x: x + dx,
      y: topPt - pad - size - index * lineHeight,
      size,
      font,
      color,
      opacity,
    });
  });
}

function drawShape(
  page: PDFPage,
  font: PDFFont,
  object: ShapeAnnotation,
  box: { x: number; y: number; width: number; height: number },
  label: string,
) {
  const text =
    object.shape === 'rect' || object.shape === 'ellipse' ? validateBoxText(font, object.text ?? '', label, false) : '';
  const rawWidth = span(object.width, label);
  const rawHeight = span(object.height, label);
  const region = fitRegion({
    left: fraction(object.left, label),
    top: fraction(object.top, label),
    width: rawWidth,
    height: text ? Math.max(rawHeight, noteLayout(box, rawWidth, text).height) : rawHeight,
  });
  const { left, top, width, height } = region;
  const color = resolveRgb(object.color);
  const opacity = clampOpacity(object.opacity, 1);
  const requestedStroke = Math.min(12, Math.max(1, Number(object.strokeWidth) || 2.5));
  const borderWidth = Math.min(requestedStroke, (width * box.width) / 2, (height * box.height) / 2);
  const inset = object.filled ? 0 : borderWidth / 2;
  const x = box.x + left * box.width + inset;
  const y = box.y + box.height - (top + height) * box.height + inset;
  const w = Math.max(1, width * box.width - 2 * inset);
  const h = Math.max(1, height * box.height - 2 * inset);
  const fillRgb = object.filled
    ? resolveRgb(object.fillColor && object.fillColor !== 'none' ? object.fillColor : object.color)
    : undefined;
  const effectiveFillColor = object.fillColor && object.fillColor !== 'none' ? object.fillColor : object.color;

  if (object.shape === 'rect') {
    page.drawRectangle({
      x,
      y,
      width: w,
      height: h,
      ...(fillRgb ? { color: fillRgb, opacity } : { borderColor: color, borderOpacity: opacity, borderWidth }),
    });
    if (text) {
      drawBoxText(
        page,
        font,
        text,
        region,
        box,
        fillRgb && !isLightHex(effectiveFillColor) ? rgb(1, 1, 1) : namedInks.black,
        opacity,
      );
    }
  } else if (object.shape === 'ellipse') {
    page.drawEllipse({
      x: x + w / 2,
      y: y + h / 2,
      xScale: w / 2,
      yScale: h / 2,
      ...(fillRgb ? { color: fillRgb, opacity } : { borderColor: color, borderOpacity: opacity, borderWidth }),
    });
    if (text) {
      drawBoxText(
        page,
        font,
        text,
        region,
        box,
        fillRgb && !isLightHex(effectiveFillColor) ? rgb(1, 1, 1) : namedInks.black,
        opacity,
      );
    }
  } else if (object.shape === 'line') {
    const vertical = h >= w * 1.5;
    const horizontal = w >= h * 1.5;
    const start = vertical ? { x: x + w / 2, y: y + h } : horizontal ? { x, y: y + h / 2 } : { x, y: y + h };
    const end = vertical ? { x: x + w / 2, y } : horizontal ? { x: x + w, y: y + h / 2 } : { x: x + w, y };
    const thickness = Math.min(requestedStroke, Math.max(1.5, Math.min(w, h)));
    page.drawLine({ start, end, thickness, color, opacity });
  } else if (object.shape === 'arrow') {
    const vertical = h >= w;
    const start = vertical ? { x: x + w / 2, y: y + h } : { x, y: y + h / 2 };
    const end = vertical ? { x: x + w / 2, y } : { x: x + w, y: y + h / 2 };
    const thickness = Math.min(requestedStroke, Math.max(1.5, Math.min(w, h) / 2));
    page.drawLine({ start, end, thickness, color, opacity });
    const head = Math.min(14, (vertical ? h : w) / 3, (vertical ? w : h) / 2);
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
        thickness,
        color,
        opacity,
      });
    }
  } else if (object.shape === 'checkmark') {
    const thickness = Math.min(requestedStroke + 0.5, Math.min(w, h) / 4);
    const p1 = { x: x + w * 0.14, y: y + h * 0.45 };
    const p2 = { x: x + w * 0.42, y: y + h * 0.18 };
    const p3 = { x: x + w * 0.88, y: y + h * 0.82 };
    page.drawLine({ start: p1, end: p2, thickness, color, opacity });
    page.drawLine({ start: p2, end: p3, thickness, color, opacity });
  } else if (object.shape === 'cross') {
    const thickness = Math.min(requestedStroke + 0.5, Math.min(w, h) / 4);
    const padX = w * 0.14;
    const padY = h * 0.14;
    page.drawLine({
      start: { x: x + padX, y: y + h - padY },
      end: { x: x + w - padX, y: y + padY },
      thickness,
      color,
      opacity,
    });
    page.drawLine({
      start: { x: x + padX, y: y + padY },
      end: { x: x + w - padX, y: y + h - padY },
      thickness,
      color,
      opacity,
    });
  } else {
    throw new ToolError(`${label} has an unknown shape. Place it again.`);
  }
}

async function drawImageAnnotation(
  pdf: PDFDocument,
  page: PDFPage,
  object: ImageAnnotation,
  box: { x: number; y: number; width: number; height: number },
  label: string,
) {
  if (!(object.bytes instanceof Uint8Array) || !object.bytes.byteLength) {
    throw new ToolError(`${label} has no image data. Choose an image again.`);
  }
  if (object.bytes.byteLength > annotateLimits.imageBytes) {
    throw new ToolError(`${label} exceeds the 5 MB image limit.`);
  }
  const region = fitRegion({
    left: fraction(object.left, label),
    top: fraction(object.top, label),
    width: span(object.width, label),
    height: span(object.height, label),
  });
  const embedded = object.mime === 'image/png' ? await pdf.embedPng(object.bytes) : await pdf.embedJpg(object.bytes);
  page.drawImage(embedded, {
    x: box.x + region.left * box.width,
    y: box.y + box.height - (region.top + region.height) * box.height,
    width: region.width * box.width,
    height: region.height * box.height,
    opacity: clampOpacity(object.opacity, 1),
  });
}

function drawRedact(
  page: PDFPage,
  object: RedactAnnotation,
  box: { x: number; y: number; width: number; height: number },
  label: string,
) {
  const region = fitRegion({
    left: fraction(object.left, label),
    top: fraction(object.top, label),
    width: span(object.width, label),
    height: span(object.height, label),
  });
  page.drawRectangle({
    x: box.x + region.left * box.width,
    y: box.y + box.height - (region.top + region.height) * box.height,
    width: region.width * box.width,
    height: region.height * box.height,
    color: resolveRgb(object.color ?? 'black'),
    opacity: 1,
    borderWidth: 0,
  });
}

function applyCropToPage(page: PDFPage, margins: CropMargins) {
  const { top, right, bottom, left } = margins;
  if (!(top || right || bottom || left)) return;
  if (
    [top, right, bottom, left].some((value) => !Number.isFinite(value) || value < 0 || value > 95) ||
    top + bottom > 95 ||
    left + right > 95
  ) {
    throw new ToolError('Enter crop margins from 0 to 95%, leaving at least 5% of width and height.');
  }
  const { x, y, width, height } = visibleBox(page);
  const rotation = normalizeRotation(page.getRotation().angle);
  const [west, south, east, north] = {
    0: [left, bottom, right, top],
    90: [top, left, bottom, right],
    180: [right, top, left, bottom],
    270: [bottom, right, top, left],
  }[rotation] ?? [left, bottom, right, top];
  page.setCropBox(
    x + (width * west) / 100,
    y + (height * south) / 100,
    width * (1 - (west + east) / 100),
    height * (1 - (south + north) / 100),
  );
}

function hasPageModifications(plan: readonly PagePlanItem[] | undefined, originalCount: number) {
  if (!plan?.length) return false;
  if (plan.length !== originalCount) return true;
  return plan.some(
    (item, index) =>
      item.source !== index + 1 ||
      normalizeRotation(item.rotation) !== 0 ||
      Boolean(item.crop && (item.crop.top || item.crop.right || item.crop.bottom || item.crop.left)),
  );
}

export async function applyAnnotations(
  file: File,
  objects: readonly PageAnnotation[],
  signal: AbortSignal,
  options: {
    flatten?: boolean;
    recognized?: boolean;
    pages?: readonly PagePlanItem[];
    watermark?: WatermarkOptions;
  } = {},
) {
  if (file.size > annotateLimits.bytes) throw new ToolError('Choose a PDF no larger than 10 MB.');
  const watermarkText = options.watermark?.text.trim() ?? '';
  const sourcePdf = await loadEditablePdf(file, signal);
  const originalCount = sourcePdf.getPageCount();
  if (originalCount > annotateLimits.pages) {
    throw new ToolError(`Use a PDF with no more than ${annotateLimits.pages} pages.`);
  }
  const pageModified = hasPageModifications(options.pages, originalCount);
  if (!objects.length && !watermarkText && !pageModified && !options.recognized) {
    throw new ToolError('Add at least one highlight, drawing, note, or shape before saving.');
  }
  if (objects.length > annotateLimits.objects) {
    throw new ToolError(`Keep annotations to ${annotateLimits.objects} items or fewer. Delete some and try again.`);
  }

  let pdf = sourcePdf;
  if (options.pages?.length && pageModified) {
    if (options.pages.length > annotateLimits.pages) {
      throw new ToolError(`Keep the PDF to ${annotateLimits.pages} pages or fewer.`);
    }
    const structuralChange =
      options.pages.length !== originalCount || options.pages.some((item, index) => item.source !== index + 1);
    if (structuralChange) {
      const rebuilt = await PDFDocument.create();
      for (const item of options.pages) {
        signal.throwIfAborted();
        if (item.source === null) {
          rebuilt.addPage([item.width ?? 595, item.height ?? 842]);
        } else {
          if (!Number.isInteger(item.source) || item.source < 1 || item.source > originalCount) {
            throw new ToolError('A referenced page no longer exists.');
          }
          const [copied] = await rebuilt.copyPages(sourcePdf, [item.source - 1]);
          rebuilt.addPage(copied);
        }
      }
      pdf = rebuilt;
    }
    for (let index = 0; index < options.pages.length; index += 1) {
      const item = options.pages[index];
      const page = pdf.getPage(index);
      const rot = normalizeRotation(item.rotation);
      if (rot) page.setRotation(degrees(normalizeRotation(page.getRotation().angle + rot)));
      if (item.crop) applyCropToPage(page, item.crop);
    }
  }

  const pageCount = pdf.getPageCount();
  const fontCache = new Map<StandardFonts, PDFFont>();
  const getFont = async (face: StandardFonts) => {
    const cached = fontCache.get(face);
    if (cached) return cached;
    const embedded = await pdf.embedFont(face);
    fontCache.set(face, embedded);
    return embedded;
  };
  const baseFont = await getFont(StandardFonts.Helvetica);

  for (const [position, object] of objects.entries()) {
    signal.throwIfAborted();
    const label = `Annotation ${position + 1}`;
    if (!Number.isInteger(object.page) || object.page < 1 || object.page > pageCount) {
      throw new ToolError(`${label} is on a missing page. Place it again.`);
    }
    const page = pdf.getPage(object.page - 1);
    const box = beginVisiblePage(page);
    if ('angle' in object && object.angle && object.height) {
      const radians = (-object.angle * Math.PI) / 180;
      const c = Math.cos(radians),
        s = Math.sin(radians);
      const x = (object.left + object.width / 2) * box.width;
      const y = (1 - object.top - object.height / 2) * box.height;
      page.pushOperators(concatTransformationMatrix(c, s, -s, c, x - c * x + s * y, y - s * x - c * y));
    }
    if (object.kind === 'highlight') drawHighlight(page, baseFont, object, box, label);
    else if (object.kind === 'ink') drawInk(page, object, box, label);
    else if (object.kind === 'note') drawNote(page, baseFont, object, box, label);
    else if (object.kind === 'text') {
      const face = standardFontFor(object.font, object.bold);
      drawTextBox(page, await getFont(face), face, object, box, label);
    } else if (object.kind === 'image') {
      await drawImageAnnotation(pdf, page, object, box, label);
    } else if (object.kind === 'redact') {
      drawRedact(page, object, box, label);
    } else {
      drawShape(page, baseFont, object, box, label);
    }
    page.pushOperators(popGraphicsState());
  }

  if (watermarkText) {
    const boldFont = await getFont(StandardFonts.HelveticaBold);
    const cleanText = validateBoxText(boldFont, watermarkText, 'Watermark', false);
    if (cleanText) {
      const wmColor = resolveRgb(options.watermark!.color);
      const wmOpacity = clampOpacity(options.watermark!.opacity, 0.25);
      for (let index = 0; index < pageCount; index += 1) {
        signal.throwIfAborted();
        const page = pdf.getPage(index);
        const box = beginVisiblePage(page);
        const layout = stampLayout(box, cleanText);
        page.drawText(cleanText, {
          x: box.x + layout.x,
          y: box.y + layout.y,
          size: layout.size,
          font: boldFont,
          color: wmColor,
          opacity: wmOpacity,
          rotate: degrees(layout.angle),
        });
        page.pushOperators(popGraphicsState());
      }
    }
  }

  let flattenedForms = 0;
  if (options.flatten) {
    signal.throwIfAborted();
    try {
      const form = pdf.getForm();
      const entries = form.getFields();
      const { AnnotationFlags, PDFSignature } = await import('pdf-lib');
      const blocked = entries.some(
        (entry) =>
          entry instanceof PDFSignature ||
          entry.acroField
            .getWidgets()
            .some((widget) =>
              [AnnotationFlags.Invisible, AnnotationFlags.Hidden, AnnotationFlags.NoView].some((flag) =>
                widget.hasFlag(flag),
              ),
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
  // Rebuild from pixels after applying masks. Never return the source text or images.
  const masks = objects.filter((item): item is RedactAnnotation => item.kind === 'redact');
  if (masks.length) {
    const { openLocalPdf } = await import('./local-pdf');
    const { addRasterPage } = await import('./raster-pdf');
    const bytes = await pdf.save();
    const source = await openLocalPdf(new File([new Uint8Array(bytes)], 'preview.pdf', { type: 'application/pdf' }), {
      signal,
      maxPages: annotateLimits.pages,
    });
    try {
      const clean = await PDFDocument.create();
      for (let n = 1; n <= pageCount; n++) {
        await addRasterPage(
          clean,
          source,
          n,
          signal,
          masks.filter((item) => item.page === n),
        );
      }
      pdf = clean;
    } finally {
      await source.close();
    }
  }
  const saved = await savePdf(pdf, `${pdfStem(file.name)}-annotated.pdf`, signal);
  if (options.flatten) {
    saved.note = flattenedForms
      ? `${objects.length} ${objects.length === 1 ? 'annotation' : 'annotations'} · ${flattenedForms} form ${flattenedForms === 1 ? 'field' : 'fields'} flattened`
      : `${objects.length} ${objects.length === 1 ? 'annotation' : 'annotations'} · no form fields to flatten`;
  }
  addResult(results, saved);
  return results;
}
