import { StandardFontEmbedder, StandardFonts } from 'pdf-lib';

export interface PageSize { width: number; height: number }
interface Region extends PageSize { left: number; top: number }

export function fitRegion(region: Region) {
  const width = Math.min(1, region.width);
  const height = Math.min(1, region.height);
  const left = Math.max(0, Math.min(region.left, 1 - width));
  const top = Math.max(0, Math.min(region.top, 1 - height));
  return { left, top, width, height };
}

const metrics = new Map<StandardFonts, StandardFontEmbedder>();

// pdf-lib writes standard-font strings as a single Tj without kerning adjustments.
// Sum individual glyph advances so even repeated pairs like AV fit the saved page.
export function textUnits(text: string, face = StandardFonts.Helvetica) {
  let font = metrics.get(face);
  if (!font) {
    font = StandardFontEmbedder.for(face as unknown as Parameters<typeof StandardFontEmbedder.for>[0]);
    metrics.set(face, font);
  }
  let width = 0;
  for (const char of text) {
    // Keep previews usable while the user corrects unsupported characters.
    try { width += font.widthOfTextAtSize(char, 1); }
    catch { width += 1; }
  }
  return width;
}

export const marginPresets: Record<string, number> = { close: 12, standard: 24, generous: 40 };

export const headerFooterStampGrey = 0.3;
export const headerFooterPositions = ['header', 'footer'] as const;
type HeaderFooterPosition = typeof headerFooterPositions[number];

export function stampLabelText(value: unknown, fallback = 'DOC') {
  return String(value || fallback).replace(/[^\x20-\x7e]/g, ' ');
}

export function headerFooterLabels(headerValue: unknown, footerValue: unknown) {
  const footer = stampLabelText(footerValue, '').trim();
  const header = stampLabelText(headerValue, footer ? '' : 'DOC');
  return { header: footer && !header.trim() ? '' : header, footer };
}

export function headerFooterStampLayout({ width, height }: PageSize, text: string, position: HeaderFooterPosition) {
  const x = Math.min(48, width * 0.1);
  const inset = Math.min(28, height * 0.3);
  const y = position === 'header' ? height - inset : inset;
  const units = textUnits(text, StandardFonts.HelveticaBold);
  const size = Math.min(10, (width - 2 * x) / units, height * 0.15);
  return { x, y, size, length: size * units };
}

export function stampLayout({ width, height }: PageSize, text: string, position?: string, margin = 'standard') {
  const units = textUnits(text, StandardFonts.HelveticaBold);
  if (position) {
    const inset = marginPresets[margin] ?? marginPresets.standard;
    const dx = Math.min(inset, width * 0.1);
    const dy = Math.min(inset, height * 0.1);
    const size = Math.min(12, (width - 2 * dx) / units, height * 0.15);
    const length = size * units;
    const [row, column] = position.split('-');
    const x = column === 'left' ? dx : column === 'right' ? width - dx - length : (width - length) / 2;
    return { x, y: row === 'top' ? height - dy - size : dy, angle: 0, size, length };
  }
  const angle = 30;
  const cos = Math.cos(Math.PI / 6);
  const sin = Math.sin(Math.PI / 6);
  // Include the rotated ascent and descent, even for a single narrow glyph.
  const size = Math.min(54, width * 0.78 / units, width * 0.9 / (units * cos + 1.3 * sin),
    height * 0.65 / (units * sin + 1.3 * cos));
  const length = units * size;
  return {
    x: width / 2 - length / 2 * cos + size / 3 * sin,
    y: height / 2 - length / 2 * sin - size / 3 * cos,
    angle, size, length,
  };
}

/** Wrap at a space when possible, then break a single oversized word by glyph. */
export function wrapText(line: string, maxWidth: number, size: number, face: StandardFonts) {
  const lines: string[] = [];
  let current = '';
  let used = 0;
  for (const char of line) {
    const advance = textUnits(char, face) * size;
    if (current && used + advance > maxWidth) {
      const split = current.lastIndexOf(' ');
      lines.push(split > 0 ? current.slice(0, split) : current);
      current = split > 0 ? current.slice(split + 1) : '';
      used = textUnits(current, face) * size;
      if (current && used + advance > maxWidth) {
        lines.push(current);
        current = '';
        used = 0;
      }
    }
    current += char;
    used += advance;
  }
  lines.push(current);
  return lines;
}

export function imageLayout(page: PageSize, width: number, aspect: number) {
  const fitted = Math.min(width, aspect * page.height / page.width);
  return { width: fitted, height: fitted * page.width / (aspect * page.height) };
}

export function editTextLayout(page: PageSize, text: string, face: StandardFonts, requested: number) {
  const units = textUnits(text, face);
  const size = Math.min(requested, page.width / (units + 0.2), page.height / 1.3);
  return { size, length: units * size, width: (units + 0.2) * size / page.width, height: 1.3 * size / page.height };
}

export function noteLayout(page: PageSize, width: number, text: string) {
  const available = page.width * width;
  const pad = Math.min(6, available * 0.12, page.height * 0.1);
  const inner = available - 2 * pad;
  let size = Math.min(11, inner / 1.1);
  let lines = wrapText(text, inner, size, StandardFonts.Helvetica);
  while (lines.length * size * 1.35 + 2 * pad > page.height) {
    size *= 0.9;
    lines = wrapText(text, inner, size, StandardFonts.Helvetica);
  }
  const lineHeight = size * 1.35;
  return { size, pad, lines, lineHeight, height: (lines.length * lineHeight + pad * 2) / page.height };
}
