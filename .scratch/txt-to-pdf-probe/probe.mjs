// Probe for txt-to-pdf. Mirrors src/tools/documents/text-pdf.ts exactly:
//   textLimit=256*1024, pageLimit=50, margin=36, letter=[612,792], fontSize=11, lineHeight=15
//   decodeText: fatal UTF-8, reject control chars, CRLF/CR -> LF
//   PdfText.wrap: tab -> 4 spaces, Helvetica charset gate, width=612-2*36-2=538,
//     break at last space (space>0) else hard-break current run
//   textPdf: split('\n'), blank wrapped lines consume 15pt but draw nothing,
//     nextPage when y-15<margin, throws 'pages' at 50 pages, 'invalid' if !trim()
//   pdfFilename: strip last extension, replace [/\\\x00-\x1f\x7f] with '-', trim, slice 120, +'.pdf'
// Processor (processor.ts -> browser-convert.ts) decodes then calls textPdf,
// filename = pdfFilename(file.name).
// Messages (browser-definition.ts): invalid/characters/pages quoted in output below.
import { writeFile, mkdir } from 'node:fs/promises';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const textLimit = 256 * 1024;
const pageLimit = 50;
const margin = 36;
const letter = [612, 792];
const fontSize = 11;
const lineHeight = 15;

class DocumentError extends Error { constructor(key) { super(key); this.key = key; } }

function decodeText(bytes) {
  if (!bytes.length || bytes.length > textLimit) throw new DocumentError('invalid');
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new DocumentError('invalid'); }
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/.test(text)) throw new DocumentError('invalid');
  return text.replace(/\r\n?/g, '\n');
}

class PdfText {
  constructor(document, font, width = letter[0], height = letter[1]) {
    this.document = document; this.font = font; this.width = width; this.height = height;
    this.characters = new Set(font.getCharacterSet());
    this.nextPage();
  }
  nextPage() {
    if (this.document.getPageCount() >= pageLimit) throw new DocumentError('pages');
    this.page = this.document.addPage([this.width, this.height]);
    this.y = this.height - margin;
  }
  wrap(line, width, size) {
    const runs = []; let current = ''; let used = 0;
    for (const char of line.replace(/\t/g, '    ')) {
      if (!this.characters.has(char.codePointAt(0))) throw new DocumentError('characters');
      const advance = this.font.widthOfTextAtSize(char, size);
      if (used + advance > width) {
        const space = current.lastIndexOf(' ');
        if (space > 0) {
          runs.push(current.slice(0, space));
          current = current.slice(space + 1);
          used = this.font.widthOfTextAtSize(current, size);
        } else { runs.push(current); current = ''; used = 0; }
      }
      current += char; used += advance;
    }
    runs.push(current);
    return runs;
  }
}

async function textPdf(text, signal = new AbortController().signal) {
  if (!text.trim()) throw new DocumentError('invalid');
  const document = await PDFDocument.create();
  const writer = new PdfText(document, await document.embedFont(StandardFonts.Helvetica));
  for (const line of text.split('\n')) {
    signal.throwIfAborted();
    for (const wrapped of writer.wrap(line, letter[0] - 2 * margin - 2, fontSize)) {
      if (writer.y - lineHeight < margin) writer.nextPage();
      if (wrapped.trim()) writer.page.drawText(wrapped, { x: margin, y: writer.y - fontSize, size: fontSize, font: writer.font });
      writer.y -= lineHeight;
    }
  }
  return document.save();
}

function pdfFilename(name) {
  return (name.replace(/\.[^.]*$/, '').replace(/[/\\\x00-\x1f\x7f]/g, '-').trim().slice(0, 120) || 'document') + '.pdf';
}

async function pdfjsRead(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      const tc = await p.getTextContent();
      const items = tc.items.filter((it) => 'str' in it).map((it) => ({
        str: it.str, x: it.transform[4], y: it.transform[5], width: it.width, height: it.height,
      }));
      const vp = p.getViewport({ scale: 1 });
      pages.push({ width: vp.width, height: vp.height, items, text: items.map((x) => x.str).join(' | ') });
    }
    return { numPages: doc.numPages, pages };
  } finally { await task.destroy(); }
}

async function runCase(label, textBytesOrText) {
  const bytes = typeof textBytesOrText === 'string' ? new TextEncoder().encode(textBytesOrText) : textBytesOrText;
  try {
    const decoded = decodeText(bytes);
    const out = await textPdf(decoded);
    const read = await pdfjsRead(out);
    const doc = await PDFDocument.load(out);
    console.log(`CASE ${label}: OK bytes=${out.length} pages=${doc.getPageCount()} sizes=${doc.getPages().map((p) => `${p.getSize().width}x${p.getSize().height}`).join(',')}`);
    read.pages.forEach((p, i) => console.log(`  p${i + 1} items=${p.items.length} text=${JSON.stringify(p.text.slice(0, 400))}`));
    return { out, read };
  } catch (e) {
    console.log(`CASE ${label}: THROW key=${e.key ?? e.message}`);
    return null;
  }
}

const LONG_LINE = 'The committee agreed to repair the north harbour steps before the winter tides arrive, and to put a short notice on the lower path so visitors who use it every day know where the work will take place.';
const notes = Array.from({ length: 50 }, (_, i) => `Note ${i + 1}: check the tide board`);
const exampleLines = [
  'Café meeting notes - harbour steps',
  LONG_LINE,
  '',
  '\tAction: Maya to photograph the steps at low tide on Friday.',
  ...notes,
];
const exampleText = exampleLines.join('\n') + '\n';
const exampleBytes = new TextEncoder().encode(exampleText);

async function main() {
  await mkdir(new URL('../../public/examples/txt-to-pdf', import.meta.url).pathname, { recursive: true });
  console.log('example input bytes=', exampleBytes.length, 'logical lines(excl trailing empty)=', exampleLines.length);
  console.log('filename meeting-notes.txt ->', pdfFilename('meeting-notes.txt'));

  // Wrap runs for the opening block, using a throwaway writer on a scratch doc.
  const scratch = await PDFDocument.create();
  const sfont = await scratch.embedFont(StandardFonts.Helvetica);
  const w = new PdfText(scratch, sfont);
  console.log('WRAP title:', JSON.stringify(w.wrap(exampleLines[0], 538, 11)));
  console.log('WRAP long:', JSON.stringify(w.wrap(LONG_LINE, 538, 11)));
  console.log('WRAP long run widths:', w.wrap(LONG_LINE, 538, 11).map((r) => Math.round(sfont.widthOfTextAtSize(r, 11) * 10) / 10));
  console.log('WRAP blank:', JSON.stringify(w.wrap('', 538, 11)));
  console.log('WRAP tab-line:', JSON.stringify(w.wrap(exampleLines[3], 538, 11)));
  console.log('WRAP tab mid-line:', JSON.stringify(w.wrap('Name\tRoom 2\tFloor 1', 538, 11)));
  console.log('chars per line at 11pt: width538 // avg? run lengths long=', w.wrap(LONG_LINE, 538, 11).map((r) => r.length));

  // Main worked example through decode+textPdf mirror.
  const decoded = decodeText(exampleBytes);
  const out = await textPdf(decoded);
  const outPath = new URL('../../public/examples/txt-to-pdf/meeting-notes.pdf', import.meta.url).pathname;
  const inPath = new URL('../../public/examples/txt-to-pdf/meeting-notes.txt', import.meta.url).pathname;
  await writeFile(inPath, exampleBytes);
  await writeFile(outPath, out);
  const doc = await PDFDocument.load(out);
  console.log(`EXAMPLE output bytes=${out.length} pages=${doc.getPageCount()} pageSize=${JSON.stringify(doc.getPage(0).getSize())} filename=${pdfFilename('meeting-notes.txt')}`);
  const read = await pdfjsRead(out);
  read.pages.forEach((p, i) => {
    console.log(`EXAMPLE page${i + 1}: ${p.width}x${p.height} items=${p.items.length}`);
    p.items.forEach((it, j) => console.log(`  [${j}] y=${it.y} x=${it.x} str=${JSON.stringify(it.str)}`));
  });

  // Lines-per-page proof: 48 short lines = 1 page; 49 = 2 pages.
  await runCase('48-short-lines', Array.from({ length: 48 }, (_, i) => `Line ${i + 1}`).join('\n'));
  await runCase('49-short-lines', Array.from({ length: 49 }, (_, i) => `Line ${i + 1}`).join('\n'));

  // Blank-line gap: y positions of Alpha / (blank) / Beta vs Alpha/Beta adjacent.
  const gap = await runCase('blank-gap', 'Alpha\n\nBeta');
  if (gap) console.log('BLANK-GAP items:', JSON.stringify(gap.read.pages[0].items));
  const noGap = await runCase('no-gap', 'Alpha\nBeta');
  if (noGap) console.log('NO-GAP items:', JSON.stringify(noGap.read.pages[0].items));

  // Long unspaced word hard-break.
  const longWord = 'x'.repeat(150);
  console.log('WRAP long-unspaced-word run lengths:', w.wrap(longWord, 538, 11).map((r) => r.length));
  await runCase('long-unspaced-word', `Before ${longWord} after`);

  // Tab expansion changes measured width (4 spaces, not a tab stop).
  const tabWrap = w.wrap('\tIndented', 538, 11)[0];
  console.log('TAB expanded prefix codes:', JSON.stringify(tabWrap.slice(0, 6)), 'width=', Math.round(sfont.widthOfTextAtSize(tabWrap, 11) * 10) / 10);

  // CRLF / CR normalization.
  await runCase('crlf', 'One\r\nTwo\rThree\nFour');

  // Western European characters that Helvetica charset holds (probe list).
  for (const probe of ['Café señor über', 'Price €10, £5, ¥100', '© 2026 - dash – quote “hi”', 'naïve façade piñata']) {
    await runCase(`western:${probe}`, probe);
  }
  // Unsupported: whole conversion throws 'characters'.
  for (const probe of ['Привет', 'こんにちは', 'Emoji 😀 test', 'Arrow → here', '← left']) {
    await runCase(`unsupported:${probe}`, probe);
  }

  // Invalid paths.
  await runCase('invalid-utf8', new Uint8Array([0xff, 0xfe, 0x41]));
  await runCase('control-char', 'Bad\x01line');
  await runCase('vertical-tab', 'Bad\x0bline');
  await runCase('empty', '');
  await runCase('whitespace-only', '  \n\t\n ');
  await runCase('spaces-only-line-then-text', '   \nReal line');

  // Oversize: decodeText throws invalid before wrap (UI also blocks at pick).
  const big = new Uint8Array(textLimit + 1).fill(65);
  await runCase('oversize-262145', big);

  // 50-page cap: 48*50=2400 short lines OK; 2401st triggers nextPage throw.
  await runCase('2400-lines-50-pages', Array.from({ length: 2400 }, (_, i) => `Line ${i + 1}`).join('\n'));
  await runCase('2401-lines-over-50', Array.from({ length: 2401 }, (_, i) => `Line ${i + 1}`).join('\n'));

  // Filename cases.
  for (const n of ['meeting-notes.txt', 'my.notes.txt', 'noext', '.txt', 'a/b\\c.txt', 'x'.repeat(130) + '.txt', '  spaced name .txt']) {
    console.log(`FILENAME ${JSON.stringify(n)} -> ${pdfFilename(n)}`);
  }

  // Trailing newline quirk check (landing may or may not use it).
  const trail = await runCase('trailing-newline-48', Array.from({ length: 48 }, (_, i) => `Line ${i + 1}`).join('\n') + '\n');
  if (trail) console.log('TRAILING-48 pages=', trail.read.numPages);
  const trail2 = await runCase('trailing-newline-1', 'Only line\n');
  if (trail2) console.log('TRAILING-1 pages=', trail2.read.numPages, 'items=', trail2.read.pages[0].items.length);

  console.log('MESSAGES invalid="Choose a nonempty, valid UTF-8 document." characters="The document contains characters outside the supported Western European font." pages="This document would exceed 50 PDF pages. Split it into smaller files."');
}
main().catch((e) => { console.error(e); process.exit(1); });
