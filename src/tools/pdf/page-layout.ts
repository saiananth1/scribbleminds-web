import { StandardFontEmbedder, StandardFonts } from 'pdf-lib';
import { pageNumbers } from './page-ranges';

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

export const headerFooterPositions = ['header', 'footer'] as const;
type HeaderFooterPlacement = `${'top' | 'bottom'}-${'left' | 'center' | 'right'}`;

function placement(edge: 'top' | 'bottom', alignment: unknown): HeaderFooterPlacement {
  const column = alignment === 'right' || alignment === 'center' ? alignment : 'left';
  return `${edge}-${column}`;
}

export function stampLabelText(value: unknown, fallback = 'DOC') {
  return String(value || fallback).replace(/[^\x20-\x7e]/g, ' ');
}

const stampSizeCaps = { small: 8, medium: 10, large: 12 } as const;
export type HeaderFooterStampSize = keyof typeof stampSizeCaps;

function headerFooterInsets(margin: string, width: number, height: number) {
  const preset = margin === 'close' ? { x: 12, y: 12 } : margin === 'generous' ? { x: 40, y: 36 } : { x: 48, y: 28 };
  return {
    insetX: Math.min(preset.x, width * 0.1),
    insetY: Math.min(preset.y, height * 0.3),
  };
}

export function headerFooterSanitized(text: string) {
  return stampLabelText(text, '');
}

export function headerFooterSettings(values: Record<string, unknown>, total: number) {
  let customPages = new Set<number>();
  let pageError = '';
  if (values.applyTo === 'custom') {
    try {
      customPages = new Set(pageNumbers(String(values.customPages ?? ''), total));
    } catch {
      pageError = total === 1 ? 'Enter page number 1 for this PDF.' : `Enter page numbers from 1 to ${total}, separated by commas.`;
    }
  }
  const footer = stampLabelText(values.footer, '').trim();
  // Whitespace-only header counts as empty, matching the footer and the FAQ.
  const header = stampLabelText(values.text, '').trim() || (footer ? '' : 'DOC');
  function settings(part: typeof headerFooterPositions[number], text: string, edge: 'top' | 'bottom') {
    const margin = values[`${part}Margin`] ?? values.stampMargin;
    const size = values[`${part}Size`] ?? values.stampSize;
    const palette = values[`${part}Palette`];
    const color = !palette || palette === 'custom' ? values[`${part}Color`] ?? values.stampColor : palette;
    const stampSize: HeaderFooterStampSize = size === 'small' || size === 'large' ? size : 'medium';
    return {
      text,
      placement: placement(edge, values[`${part}Alignment`]),
      margin: margin === 'close' || margin === 'generous' ? margin : 'standard',
      stampSize,
      bold: values[`${part}Bold`] === true,
      color: typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color : '#000000',
    };
  }
  return {
    header: settings('header', footer && !header.trim() ? '' : header, 'top'),
    footer: settings('footer', footer, 'bottom'),
    pageError,
    includesPage(page: number) {
      switch (values.applyTo) {
        case 'custom': return customPages.has(page);
        case 'first': return page === 1;
        case 'last': return page === total;
        case 'odd': return page % 2 === 1;
        case 'even': return page % 2 === 0;
        default: return true;
      }
    },
  };
}

export function headerFooterStampLayout(
  { width, height }: PageSize,
  text: string,
  position: HeaderFooterPlacement,
  margin = 'standard',
  stampSize: HeaderFooterStampSize = 'medium',
  bold = false,
) {
  const [row, column] = position.split('-');
  const { insetX, insetY } = headerFooterInsets(margin, width, height);
  const units = textUnits(text, bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
  const cap = stampSizeCaps[stampSize] ?? stampSizeCaps.medium;
  const size = Math.min(cap, (width - 2 * insetX) / units, height * 0.15);
  const length = size * units;
  const x = column === 'right' ? width - insetX - length : column === 'center' ? (width - length) / 2 : insetX;
  const y = row === 'bottom' ? insetY : height - insetY;
  return { x, y, size, length };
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
  const inner = Math.max(1, available - 2 * pad);
  const paragraphs = text.replace(/\r\n?/g, '\n').split('\n');
  let size = Math.min(11, inner / 1.1);
  const layoutLines = (pt: number) =>
    paragraphs.flatMap((paragraph) => (paragraph ? wrapText(paragraph, inner, pt, StandardFonts.Helvetica) : ['']));
  let lines = layoutLines(size);
  while (lines.length * size * 1.35 + 2 * pad > page.height && size > 2) {
    size *= 0.9;
    lines = layoutLines(size);
  }
  const lineHeight = size * 1.35;
  return { size, pad, lines, lineHeight, height: (lines.length * lineHeight + pad * 2) / page.height };
}
