import { StandardFonts } from 'pdf-lib';
import { textUnits, type PageSize } from './page-layout';

export const styleFonts = {
  classic: StandardFonts.HelveticaOblique,
  handwritten: StandardFonts.TimesRomanItalic,
  bold: StandardFonts.CourierOblique,
} as const;

/** The signature, rule and optional dated label move as one block, measured from its top left. */
export function signatureLayout(page: PageSize, anchor: { x: number; y: number; scale: number },
  name: string, style: keyof typeof styleFonts, aspect?: number, includeDate = true) {
  const now = new Date();
  const date = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  const label = includeDate ? (aspect ? `Signed on ${date}` : `Signed by ${name} on ${date}`) : '';
  const margin = Math.min(8, page.width * 0.04, page.height * 0.04);
  const available = page.width - 2 * margin;
  const labelUnits = label ? textUnits(label) : 0;
  const labelSize = label ? Math.min(9, available / labelUnits, page.height * 0.12) : 0;
  const labelWidth = labelUnits * labelSize;
  const units = textUnits(name, styleFonts[style]);
  const size = Math.min(28 * anchor.scale, available / (units + 0.65), page.height * 0.45);
  const markWidth = aspect
    ? Math.min(Math.min(page.width * 0.45, 220) * anchor.scale, available, page.height * 0.3 * aspect)
    : units * size;
  const markHeight = aspect ? markWidth / aspect : size * 1.3;
  const offset = aspect ? 0 : size * 0.15;
  const ruleWidth = aspect ? markWidth : markWidth + size * 0.65;
  const width = Math.max(labelWidth, ruleWidth);
  const height = includeDate ? markHeight + labelSize * 1.9 : aspect ? markHeight : markHeight + Math.min(2, size * 0.1);
  const left = Math.min(page.width - margin - width, Math.max(margin, anchor.x * page.width));
  const top = Math.min(page.height - margin - height, Math.max(margin, anchor.y * page.height));
  return { left, top, width, height, size, offset, markWidth, markHeight, ruleWidth,
    label, labelSize, labelWidth, labelBaseline: markHeight + labelSize * 1.55 };
}
