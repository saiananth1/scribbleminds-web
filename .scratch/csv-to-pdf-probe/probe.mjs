// Mirror of src/tools/documents/csv-pdf.ts + text-pdf.ts (PdfText/decodeText subset)
// using repo pdf-lib 1.17.1. pdfjs-dist legacy used only to extract text/pages.
// NOTE: byte-for-byte PDF equivalence with browser run is NOT asserted: pdf-lib
// save() embeds creation/modification dates + document ID, so bytes can differ
// run-to-run even for identical layout calls. We assert %PDF, page count, text.
import { writeFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const textLimit = 256 * 1024;
const pageLimit = 50;
const margin = 36;
const letter = [612, 792];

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
}

// verbatim parseCsv
function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let quoted = false; let i = 0;
  const pushCell = () => { row.push(cell); cell = ''; };
  const pushRow = () => { rows.push(row); row = []; };
  while (i < text.length) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') { cell += '"'; i += 2; continue; }
        quoted = false; i += 1; continue;
      }
      cell += char; i += 1; continue;
    }
    if (char === '"') { quoted = true; i += 1; continue; }
    if (char === ',') { pushCell(); i += 1; continue; }
    if (char === '\n') { pushCell(); pushRow(); i += 1; continue; }
    cell += char; i += 1;
  }
  pushCell();
  if (row.length > 1 || row[0].trim() !== '' || rows.length === 0) pushRow();
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

// verbatim csvPdf layout (signal omitted)
async function csvPdf(rawText) {
  if (!rawText.trim()) throw new DocumentError('invalid');
  const rows = parseCsv(rawText.replace(/\r\n?/g, '\n'));
  if (!rows.length) throw new DocumentError('invalid');
  const columns = Math.max(...rows.map((r) => r.length));
  if (columns < 1 || columns > 12) throw new DocumentError('invalid');
  if (rows.length > 200) throw new DocumentError('pages');
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const writer = new PdfText(document, regular);
  const usable = 612 - margin * 2;
  const headerSize = 10, cellSize = 9, rowHeight = 16;
  const colWidth = usable / columns;
  const renderRow = (cells, header) => {
    if (writer.y - rowHeight < margin) writer.nextPage();
    const font = header ? bold : regular;
    const size = header ? headerSize : cellSize;
    for (let c = 0; c < columns; c += 1) {
      const value = (cells[c] ?? '').trim();
      if (![...value].every((ch) => writer.characters.has(ch.codePointAt(0)))) {
        throw new DocumentError('characters');
      }
      const x = margin + c * colWidth;
      writer.page.drawRectangle({ x, y: writer.y - rowHeight, width: colWidth, height: rowHeight, borderWidth: 0.75, borderColor: rgb(0.65, 0.65, 0.65) });
      const clipped = value.length > 48 ? `${value.slice(0, 47)}…` : value;
      if (clipped) writer.page.drawText(clipped, { x: x + 4, y: writer.y - rowHeight + 4, size, font });
    }
    writer.y -= rowHeight;
  };
  renderRow(rows[0], true);
  for (const row of rows.slice(1)) renderRow(row, false);
  return document.save();
}

async function extract(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
      pages.push(content.items.flatMap((it) => 'str' in it && it.str.trim() ? [it.str] : []).join(' '));
    }
    const meta = await pdf.getMetadata().catch(() => ({}));
    const page1 = await pdf.getPage(1);
    const vp = page1.getViewport({ scale: 1 });
    return { numPages: pdf.numPages, pages, title: meta?.info?.Title ?? null, width: vp.width, height: vp.height };
  } finally { await task.destroy(); }
}

async function run(name, text) {
  try {
    const bytes = await csvPdf(text);
    const ex = await extract(bytes);
    console.log(`\n== ${name} == OK bytes=${bytes.length} header=${new TextDecoder().decode(bytes.slice(0, 5))} pages=${ex.numPages} size=${ex.width}x${ex.height} title=${JSON.stringify(ex.title)}`);
    ex.pages.forEach((p, i) => console.log(` page${i + 1}: ${JSON.stringify(p)}`));
    return { bytes, ex };
  } catch (e) {
    console.log(`\n== ${name} == ERROR key=${e.key ?? '(none)'} msg=${e.message}`);
    return { error: e };
  }
}

const longCell = 'A very long project reference that keeps going beyond forty eight characters';
console.log('longCell len', longCell.length, 'clipped47+ellipsis=', JSON.stringify(longCell.slice(0, 47) + '…'), 'len', (longCell.slice(0, 47) + '…').length);

const worked = [
  'name,team,note',
  '"Reyes, Amelia",Lisbon,"Said ""ready"" on Friday"',
  'Jonas,Oslo,',
  `Priya,Porto,${longCell}`,
].join('\n') + '\n';
const workedRun = await run('worked example', worked);
if (workedRun.bytes) {
  await writeFile('tests/fixtures/examples/csv-to-pdf/team.pdf', workedRun.bytes);
  console.log('wrote tests/fixtures/examples/csv-to-pdf/team.pdf', workedRun.bytes.length);
}

// Parser-level assertions
console.log('\n-- parseCsv direct --');
const cases = {
  quotedComma: '"Reyes, Amelia",Lisbon',
  escapedQuotes: '"Said ""ready"" now",x',
  crlf: 'a,b\r\nc,d\r\n',
  blankAndCommaOnly: 'a,b\n\n,,\n  \nc,d\n',
  raggedShort: 'a,b,c\nx,y\n',
  raggedLong: 'a,b\nx,y,z\n',
  semicolon: 'a;b;c\nx;y;z',
  singleColumn: 'only\none\ncolumn',
  quotedNewline: '"line1\nline2",x\ny,z',
  spacesTrim: '  a  ,  b \n c , d ',
  noTrailingNewline: 'a,b\nc,d',
  midFieldQuote: 'a"b,c\nd,e',
  bomCell: '\uFEFFname,city\nAna,Porto',
};
for (const [k, v] of Object.entries(cases)) console.log(k, JSON.stringify(parseCsv(v.replace(/\r\n?/g, '\n'))));

console.log('\n-- decodeText --');
for (const [k, bytes] of Object.entries({
  bom: new TextEncoder().encode('\uFEFFname,city\nAna,Porto'),
  invalidUtf8: new Uint8Array([0xff, 0xfe, 0x61]),
  ctrl: new TextEncoder().encode('a,b\x01c,d'),
  empty: new Uint8Array(0),
})) {
  try { console.log(k, 'OK', JSON.stringify(decodeText(bytes))); }
  catch (e) { console.log(k, 'ERROR', e.key); }
}

await run('CRLF file', 'name,city\r\nAna,Porto\r\n');
await run('blank+comma-only filtered', 'a,b\n\n,,\nc,d\n');
await run('ragged short (padded)', 'a,b,c\nx,y\n');
await run('ragged long (widest wins)', 'a,b\nx,y,z\n');
await run('semicolon = 1 column', 'name;city\nAna;Porto');
await run('single column', 'only\none\ncolumn');
await run('quoted newline cell', '"line1\nline2",x\ny,z');
await run('empty string', '');
await run('whitespace only', '  \n  \n');
await run('13 columns', Array.from({ length: 13 }, (_, i) => `c${i}`).join(',') + '\nx,y');
await run('201 rows', ['h1,h2', ...Array.from({ length: 200 }, (_, i) => `r${i},v`)].join('\n'));
await run('emoji unsupported', 'name,note\nAna,ok 🚀');
await run('BOM via decodeText path', decodeText(new TextEncoder().encode('\uFEFFname,city\nAna,Porto')));
// unsupported char beyond 48 chars in a long cell (would be clipped, but check runs first)
await run('unsupported after 48', 'h\n' + 'x'.repeat(50) + '🚀');

// 200 rows pagination + header repetition?
const rows200 = ['name,team', ...Array.from({ length: 199 }, (_, i) => `Person${i + 1},Team${(i % 3) + 1}`)].join('\n');
const r200 = await run('200 rows total (header+199)', rows200);
if (r200.ex) {
  console.log('rows per page check: page counts text lens', r200.ex.pages.map((p) => p.length));
  console.log('header "name" on page1?', r200.ex.pages[0].includes('name'), 'on page2?', r200.ex.pages[1]?.includes('name'));
  console.log('last person on last page?', r200.ex.pages.at(-1).includes('Person199'));
}
// 45-row boundary probe: header+44 =45 rows fills page1?
await run('45 rows (hdr+44)', ['name,team', ...Array.from({ length: 44 }, (_, i) => `P${i + 1},T`)].join('\n'));
await run('46 rows (hdr+45) spills?', ['name,team', ...Array.from({ length: 45 }, (_, i) => `P${i + 1},T`)].join('\n'));
// exactly 48-char cell kept, 49-char clipped
await run('48 vs 49 char cells', `h\n${'a'.repeat(48)}\n${'b'.repeat(49)}`);
// no header toggle: first row always bold 10pt - extraction unaffected; note in code
console.log('\nmeta check: PDFDocument.create() sets no Title in csvPdf (see above title=null expected)');
