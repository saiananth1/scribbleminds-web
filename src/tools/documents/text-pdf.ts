import { endMarkedContent, PDFDocument, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import type { ArabicLayout } from './arabic';

export const textLimit = 256 * 1024;
export const pageLimit = 50;
const margin = 36;
const letter = [612, 792] as const;
const fontSize = 11;
const lineHeight = 15;

export class DocumentError extends Error {
  constructor(readonly key: string) { super(key); }
}

export function decodeText(bytes: Uint8Array, maxBytes = textLimit) {
  if (!bytes.length || bytes.length > maxBytes) throw new DocumentError('invalid');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new DocumentError('invalid');
  }
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/.test(text)) throw new DocumentError('invalid');
  return text.replace(/\r\n?/g, '\n');
}

export class PdfText {
  page!: PDFPage;
  y = 0;
  readonly characters: Set<number>;

  constructor(
    readonly document: PDFDocument,
    readonly font: PDFFont,
    readonly width = letter[0] as number,
    readonly height = letter[1] as number,
    readonly fallback: Map<string, PDFFont> = new Map(),
    readonly arabic?: ArabicLayout,
  ) {
    this.characters = new Set(font.getCharacterSet());
    this.nextPage();
  }

  nextPage() {
    if (this.document.getPageCount() >= pageLimit) throw new DocumentError('pages');
    this.page = this.document.addPage([this.width, this.height]);
    this.y = this.height - margin;
  }

  private faceFor(char: string): PDFFont {
    const face = this.fallback.get(char);
    if (face) return face;
    if (this.characters.has(char.codePointAt(0)!)) return this.font;
    throw new DocumentError('characters');
  }

  private splitRuns(text: string): { font: PDFFont; text: string }[] {
    const runs: { font: PDFFont; text: string }[] = [];
    for (const char of text) {
      const face = this.faceFor(char);
      const last = runs.at(-1);
      if (last?.font === face) last.text += char;
      else runs.push({ font: face, text: char });
    }
    return runs;
  }

  private measure(text: string, size: number): number {
    if (!text) return 0;
    if (!this.fallback.size) return this.font.widthOfTextAtSize(text, size);
    let width = 0;
    for (const run of this.splitRuns(text)) {
      width += run.font === this.arabic?.font
        ? this.arabic.width(run.text, size)
        : run.font.widthOfTextAtSize(run.text, size);
    }
    return width;
  }

  wrap(line: string, width: number, size: number): string[] {
    if (this.arabic && /\p{Script_Extensions=Arabic}/u.test(line)) {
      return this.arabic.wrap(line.replace(/\t/g, '    '), width, size, word => this.measure(word, size));
    }
    const runs: string[] = [];
    let current = '';
    let used = 0;
    for (const char of line.replace(/\t/g, '    ')) {
      const face = this.faceFor(char);
      const advance = face.widthOfTextAtSize(char, size);
      if (used + advance > width) {
        const space = current.lastIndexOf(' ');
        if (space > 0) {
          runs.push(current.slice(0, space));
          current = current.slice(space + 1);
          used = this.measure(current, size);
        } else {
          runs.push(current);
          current = '';
          used = 0;
        }
      }
      current += char;
      used += advance;
    }
    runs.push(current);
    return runs;
  }

  drawLine(line: string, x: number, y: number, size: number, direction?: 'rtl' | 'ltr') {
    if (!this.fallback.size) {
      this.page.drawText(line, { x, y, size, font: this.font });
      return;
    }
    if (this.arabic && direction) this.arabic.beginLine(this.page, line);
    const runs = this.arabic && direction
      ? this.arabic.runs(line, ch => this.faceFor(ch), direction)
      : this.splitRuns(line);
    if (!direction && /^[\p{Script=Thaana}. ]+$/u.test(line)) runs.reverse();
    let left = x;
    for (const run of runs) {
      if (run.font === this.arabic?.font) {
        left += this.arabic.draw(this.page, run.text, left, y, size);
        continue;
      }
      this.page.drawText(run.text, { x: left, y, size, font: run.font });
      left += run.font.widthOfTextAtSize(run.text, size);
    }
    if (this.arabic && direction) this.page.pushOperators(endMarkedContent());
  }
}

export async function textPdf(text: string, signal: AbortSignal) {
  if (!text.trim()) throw new DocumentError('invalid');
  // Khmer clusters need shaping the fallback fonts cannot do; refuse rather than garble.
  if (/[\u1780-\u17ff]/.test(text)) throw new DocumentError('characters');
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const supported = new Set(regular.getCharacterSet());
  const missing = new Set<string>();
  for (const char of text) {
    if (char === '\n' || char === '\t') continue;
    if (!supported.has(char.codePointAt(0)!)) missing.add(char);
  }
  const { fonts, amiri } = missing.size
    ? await (await import('./csv-fonts')).csvFonts(document, missing, signal)
    : { fonts: new Map<string, PDFFont>(), amiri: undefined };
  const arabic = amiri && new (await import('./arabic')).ArabicLayout(amiri.font, amiri.bytes);
  const writer = new PdfText(document, regular, letter[0], letter[1], fonts, arabic);
  for (const line of text.split('\n')) {
    signal.throwIfAborted();
    const direction = arabic && /\p{Script_Extensions=Arabic}/u.test(line) ? arabic.direction(line) : undefined;
    for (const wrapped of writer.wrap(line, letter[0] - 2 * margin - 2, fontSize)) {
      // Blank lines never force a page: the trailing newline would otherwise
      // push a full page over the limit.
      if (wrapped.trim()) {
        if (writer.y - lineHeight < margin) writer.nextPage();
        writer.drawLine(wrapped, margin, writer.y - fontSize, fontSize, direction);
      }
      writer.y -= lineHeight;
    }
  }
  return document.save();
}

export function pdfFilename(name: string) {
  return (name.replace(/\.[^.]*$/, '').replace(/[/\\\x00-\x1f\x7f]/g, '-').trim().slice(0, 120) || 'document') + '.pdf';
}
