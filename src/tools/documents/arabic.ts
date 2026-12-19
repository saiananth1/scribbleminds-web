import bidiFactory from 'bidi-js';
import fontkit, { type GlyphRun } from '@pdf-lib/fontkit';
import {
  beginText, endText, PDFHexString, PDFName, PDFOperator, PDFOperatorNames, popGraphicsState, pushGraphicsState,
  setFontAndSize, setTextMatrix, showText, type PDFFont, type PDFPage,
} from 'pdf-lib';

const bidi = bidiFactory();
const graphemes = new Intl.Segmenter('ar', { granularity: 'grapheme' });

export class ArabicLayout {
  private readonly face;

  constructor(readonly font: PDFFont, bytes: Uint8Array) {
    this.face = fontkit.create(bytes);
  }

  // Bidi determines where runs go. Fontkit takes logical Unicode and already
  // orders the shaped glyphs right to left, including combining marks.
  runs(line: string, faceFor: (ch: string) => PDFFont, direction: 'rtl' | 'ltr') {
    const levels = bidi.getEmbeddingLevels(line, direction);
    const runs: { font: PDFFont; text: string; rtl: boolean }[] = [];
    for (const index of bidi.getReorderedIndices(line, levels)) {
      const rtl = !!(levels.levels[index] & 1);
      const ch = (rtl && bidi.getMirroredCharacter(line[index])) || line[index];
      // Keep inter-word spaces in the same shaped run for search and copy.
      const font = rtl && ch === ' ' ? this.font : faceFor(ch);
      const last = runs.at(-1);
      if (last?.font === font && last.rtl === rtl) last.text += ch;
      else runs.push({ font, text: ch, rtl });
    }
    for (const run of runs) {
      if (run.font !== this.font) continue;
      // Arabic-Indic numbers have an even level but Fontkit detects the
      // Arabic script and reverses them too. Feed it the opposite order.
      if (/\p{Script=Arabic}/u.test(run.text)) run.text = [...run.text].reverse().join('');
    }
    return runs;
  }

  // Measure shaped words, since individual Arabic letters change width in
  // context. Only split a word between graphemes if it cannot fit a line.
  wrap(line: string, width: number, size: number, measure: (s: string) => number) {
    const lines: string[] = [];
    const spaceWidth = this.width(' ', size);
    let current = '';
    let used = 0;
    for (const word of line.split(/( +)/)) {
      if (!word) continue;
      // Avoid shaping an entire file as a single word.
      const advance = word.startsWith(' ') ? word.length * spaceWidth
        : word.length > 512 ? Infinity : measure(word);
      if (used + advance > width && current) {
        lines.push(current.trimEnd());
        current = '';
        used = 0;
        if (word.startsWith(' ')) continue;
      }
      if (advance <= width) {
        current += word;
        used += advance;
      } else {
        // Search for a fitting prefix instead of reshaping at every letter.
        const parts = Array.from(graphemes.segment(word), part => part.segment);
        for (let start = 0; start < parts.length;) {
          let low = start + 1;
          let high = Math.min(parts.length, start + 512);
          while (low < high) {
            const mid = Math.ceil((low + high) / 2);
            if (measure(parts.slice(start, mid).join('')) <= width) low = mid;
            else high = mid - 1;
          }
          const chunk = parts.slice(start, low).join('');
          if (low < parts.length) lines.push(chunk);
          else {
            current = chunk;
            used = measure(chunk);
          }
          start = low;
        }
      }
    }
    lines.push(current);
    return lines;
  }

  direction(line: string) {
    return bidi.getEmbeddingLevels(line).paragraphs[0].level & 1 ? 'rtl' : 'ltr';
  }

  width(text: string, size: number) {
    return this.face.layout(text).advanceWidth * size / this.face.unitsPerEm;
  }

  // Preserve source order for selection and assistive technology even
  // when Latin text or numbers interrupt a right-to-left line.
  beginLine(page: PDFPage, line: string) {
    const actual = PDFHexString.fromText(line);
    page.pushOperators(PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [
      PDFName.of('Span'), `<< /ActualText ${actual} >>`,
    ]));
  }

  draw(page: PDFPage, text: string, x: number, y: number, size: number) {
    const layout = this.face.layout(text);
    const scale = size / this.face.unitsPerEm;
    if (layout.positions.some((p, i) => p.xOffset || p.yOffset || p.xAdvance !== layout.glyphs[i].advanceWidth)) {
      this.drawPositioned(page, text, layout, x, y, size, scale);
    } else {
      page.drawText(text, { x, y, size, font: this.font });
    }
    return layout.advanceWidth * scale;
  }

  // pdf-lib encodes the contextual glyphs but omits OpenType offsets. Retain
  // its subset IDs and Unicode mapping while positioning vowel marks and joins.
  private drawPositioned(page: PDFPage, text: string, layout: GlyphRun, x: number, y: number, size: number, scale: number) {
    const encoded = this.font.encodeText(text).asString();
    const key = page.node.newFontDictionary(this.font.name, this.font.ref);
    page.pushOperators(pushGraphicsState(), beginText(), setFontAndSize(key, size));
    for (const [i, pos] of layout.positions.entries()) {
      page.pushOperators(
        setTextMatrix(1, 0, 0, 1, x + pos.xOffset * scale, y + pos.yOffset * scale),
        showText(PDFHexString.of(encoded.slice(i * 4, i * 4 + 4))),
      );
      x += pos.xAdvance * scale;
    }
    page.pushOperators(endText(), popGraphicsState());
  }
}
