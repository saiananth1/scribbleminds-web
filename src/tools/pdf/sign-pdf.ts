import { signatureLayout, styleFonts } from './sign-layout';
import { StandardFonts, rgb, popGraphicsState, type PDFFont, type PDFImage } from 'pdf-lib';
import { ToolError, type ToolJob, type ToolResult } from '../types';
import { loadEditablePdf, savePdf, beginVisiblePage } from './edit-pdf';
import { addResult, pdfStem } from './pdf-files';

export type SignMode = 'typed' | 'drawn';
export type SignStyle = 'classic' | 'handwritten' | 'bold';
export type SignColor = 'black' | 'blue' | 'red';

export interface SignPlacementSpec {
  mode: SignMode;
  name?: string;
  drawing?: string;
  style?: SignStyle;
  color?: SignColor;
  page?: number;
  x?: number;
  y?: number;
  scale?: number;
  includeDate?: boolean;
}

const maxSignatures = 50;

const signColors = {
  black: rgb(0, 0, 0),
  blue: rgb(0x22 / 255, 0x51 / 255, 0xff / 255),
  red: rgb(0xd5 / 255, 0x1f / 255, 0x31 / 255),
} as const;

const metaColor = rgb(0.2, 0.2, 0.2);

function asText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

function parseMode(value: unknown): SignMode {
  return asText(value) === 'drawn' ? 'drawn' : 'typed';
}

function parseStyle(value: unknown): SignStyle {
  const text = asText(value);
  return text === 'handwritten' || text === 'bold' ? text : 'classic';
}

function parseColor(value: unknown): SignColor {
  const text = asText(value);
  return text === 'blue' || text === 'red' ? text : 'black';
}

function parseFraction(value: number | undefined): number | undefined {
  return value === undefined || !Number.isFinite(value) || value < 0 || value > 1 ? undefined : value;
}

function parseScale(value: unknown): number | undefined {
  const parsed = asNumber(value);
  return parsed === undefined || !Number.isFinite(parsed) || parsed <= 0 || parsed > 400 ? undefined : parsed;
}

function parseIncludeDate(value: unknown): boolean {
  return value !== false && value !== 'false';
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

interface NormalizedPlacement {
  mode: SignMode;
  name: string;
  drawing: string;
  style: SignStyle;
  color: SignColor;
  page?: number;
  x?: number;
  y?: number;
  scale?: number;
  includeDate: boolean;
}

function normalizePlacement(raw: Record<string, unknown>): NormalizedPlacement {
  const mode = parseMode(raw.mode);
  const name = asText(raw.name).trim();
  const drawing = asText(raw.drawing);
  if (mode === 'typed') {
    if (!name || name.length > 80 || /[\p{C}]/u.test(name)) {
      throw new ToolError('Enter your name as you want it to appear, up to 80 characters.');
    }
  } else if (!drawing) {
    throw new ToolError('Draw your signature in the pad before signing.');
  }
  return {
    mode,
    name,
    drawing,
    style: parseStyle(raw.style),
    color: parseColor(raw.color),
    page: asNumber(raw.page),
    x: parseFraction(asNumber(raw.x)),
    y: parseFraction(asNumber(raw.y)),
    scale: parseScale(raw.scale),
    includeDate: parseIncludeDate(raw.includeDate),
  };
}

function parsePlacements(fields: ToolJob['fields']): NormalizedPlacement[] {
  const rawList = asText(fields.signatures).trim();
  if (!rawList) return [normalizePlacement(fields)];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawList);
  } catch {
    throw new ToolError('The placed signatures could not be read. Place your signature again.');
  }
  if (!Array.isArray(parsed) || !parsed.length) {
    throw new ToolError('Place at least one signature before signing.');
  }
  if (parsed.length > maxSignatures) {
    throw new ToolError(`Keep signatures to ${maxSignatures} or fewer per PDF.`);
  }
  return parsed.map((entry) => {
    if (!entry || typeof entry !== 'object') {
      throw new ToolError('A placed signature was incomplete. Remove it and place it again.');
    }
    return normalizePlacement(entry as Record<string, unknown>);
  });
}

export async function signPdf({ files, fields, signal }: ToolJob): Promise<ToolResult[]> {
  const file = files.pdf[0];
  const placements = parsePlacements(fields);
  const pdf = await loadEditablePdf(file, signal);
  const pages = pdf.getPages();
  if (!pages.length) throw new ToolError('Choose a PDF with at least one page.');

  const embeddedFonts = new Map<SignStyle, PDFFont>();
  const getStyleFont = async (style: SignStyle) => {
    const cached = embeddedFonts.get(style);
    if (cached) return cached;
    const font = await pdf.embedFont(styleFonts[style]);
    embeddedFonts.set(style, font);
    return font;
  };
  let labelFont: PDFFont | undefined;
  const getLabelFont = async () => {
    labelFont ??= await pdf.embedFont(StandardFonts.Helvetica);
    return labelFont;
  };
  const embeddedImages = new Map<string, PDFImage>();
  const getDrawingImage = async (dataUrl: string) => {
    const cached = embeddedImages.get(dataUrl);
    if (cached) return cached;
    const image = await pdf.embedPng(pngBytes(dataUrl));
    embeddedImages.set(dataUrl, image);
    return image;
  };

  for (const item of placements) {
    signal.throwIfAborted();
    const requested = item.page;
    const target = requested === undefined ? pages.length - 1 : Math.trunc(requested) - 1;
    if (requested !== undefined && (!Number.isInteger(requested) || target < 0 || target >= pages.length)) {
      throw new ToolError(`Choose a page from 1 to ${pages.length}.`);
    }
    const page = pages[target];
    const font = item.mode === 'typed' ? await getStyleFont(item.style) : undefined;
    if (item.mode === 'typed' && font) {
      try {
        font.encodeText(item.name);
      } catch {
        throw new ToolError('Some characters are unavailable in the signature font. Use Latin text and common punctuation.');
      }
    }
    const image = item.mode === 'drawn' ? await getDrawingImage(item.drawing) : undefined;
    const box = beginVisiblePage(page);
    try {
      const x = item.x ?? 40 / Math.max(80, box.width);
      const y = item.y ?? 1 - 98 / Math.max(120, box.height);
      const scale = (item.scale ?? 100) / 100;
      const layout = signatureLayout(box, { x, y, scale }, item.name, item.style, image && image.width / image.height, item.includeDate);
      const { left, size, markHeight, markWidth } = layout;
      if (!image && size < 8) throw new ToolError('Name too long for this page — shorten it or pick another page.');
      if (image && (markWidth < 24 || markHeight < 12)) {
        throw new ToolError('The drawn signature is too small to place. Draw larger strokes and try again.');
      }
      const top = box.height - layout.top;
      if (image) {
        page.drawImage(image, { x: left, y: top - markHeight, width: markWidth, height: markHeight });
      } else if (font) {
        page.drawText(item.name, { x: left + layout.offset, y: top - size, size, font, color: signColors[item.color] });
        page.drawLine({
          start: { x: left, y: top - markHeight },
          end: { x: left + layout.ruleWidth, y: top - markHeight },
          thickness: Math.min(1, size / 5), color: signColors[item.color],
        });
      }
      if (layout.label) {
        page.drawText(layout.label, {
          x: left, y: top - layout.labelBaseline, size: layout.labelSize, font: await getLabelFont(), color: metaColor,
        });
      }
    } finally {
      page.pushOperators(popGraphicsState());
    }
  }

  signal.throwIfAborted();
  const results: ToolResult[] = [];
  addResult(results, await savePdf(pdf, `${pdfStem(file.name)}-signed.pdf`, signal));
  return results;
}
