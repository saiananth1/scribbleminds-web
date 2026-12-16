// Probe mirroring src/tools/suite/pdf-workbench-suite.ts pdf-header-footer branch
// (lines 227-245) exactly:
//   font = HelveticaBold
//   prefix = String(values.text || 'DOC').replace(/[^\x20-\x7e]/g, ' ')
//   page.drawText(prefix, { x: 48, y: height - 28, size: 10, font, color: rgb(0.3,0.3,0.3) })
//   output `${stem}-header-footer.pdf`, meta `Stamped ${count} page(s).`
// NOTE: stamp-pdf.ts has NO header/footer branch (only numbered/watermarked);
// there is no footer text, no position/margin field, no token substitution,
// and no skip-first-page control for this tool. The probe verifies each gap.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const OUT = new URL('.', import.meta.url).pathname;
const FIX = new URL('../../tests/fixtures/examples/pdf-header-footer/', import.meta.url).pathname;
await mkdir(FIX, { recursive: true });

async function buildInput() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const headings = [
    'Agreement - first page',
    'Agreement - second page',
    'Agreement - third page',
  ];
  for (const h of headings) {
    const page = pdf.addPage([612, 792]); // US Letter, 612 x 792 pt
    page.drawText(h, { font, size: 18, x: 72, y: 700, color: rgb(0, 0, 0) });
    page.drawText('Body text sits below the top margin band.', { font, size: 12, x: 72, y: 660, color: rgb(0, 0, 0) });
  }
  return pdf.save();
}

// Verbatim port of the pdf-header-footer branch.
async function applyHeader(inputBytes, rawText) {
  const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true, updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const prefix = String(rawText || 'DOC').replace(/[^\x20-\x7e]/g, ' ');
  const params = [];
  doc.getPages().forEach((page, idx) => {
    const { width, height } = page.getSize();
    const w = font.widthOfTextAtSize(prefix, 10);
    params.push({ page: idx + 1, width, height, x: 48, y: height - 28, size: 10, text: prefix, fontWidth: w, rightEdge: 48 + w });
    page.drawText(prefix, { x: 48, y: height - 28, size: 10, font, color: rgb(0.3, 0.3, 0.3) });
  });
  const bytes = await doc.save();
  return { bytes, prefix, params, meta: `Stamped ${doc.getPageCount()} page(s).` };
}

async function readBack(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      pages.push({
        viewport: { width: vp.width, height: vp.height },
        items: content.items.filter((it) => 'str' in it).map((it) => ({ text: it.str, x: it.transform[4], y: it.transform[5], width: it.width, height: it.height })),
      });
    }
    return pages;
  } finally { await task.destroy(); }
}

const inputBytes = await buildInput();
await writeFile(`${FIX}agreement-input.pdf`, inputBytes);
await writeFile(`${OUT}agreement-input.pdf`, inputBytes);
console.log(`input agreement-input.pdf bytes=${inputBytes.length} sha256=${createHash('sha256').update(inputBytes).digest('hex')}`);

async function run(label, text) {
  const { bytes, prefix, params, meta } = await applyHeader(inputBytes, text);
  const pages = await readBack(bytes);
  console.log(`\n=== ${label} rawText=${JSON.stringify(text)} ===`);
  console.log(`output filename=agreement-header-footer.pdf bytes=${bytes.length} meta="${meta}" prefix=${JSON.stringify(prefix)} sha256=${createHash('sha256').update(bytes).digest('hex')}`);
  pages.forEach((p, i) => {
    const stamp = p.items.filter((it) => it.text === prefix);
    console.log(` page ${i + 1} viewport=${p.viewport.width}x${p.viewport.height} params=${JSON.stringify(params[i])}`);
    console.log(`  pdfjs stamp=${JSON.stringify(stamp)} all=${JSON.stringify(p.items.map((it) => it.text))}`);
  });
  await writeFile(`${OUT}${label}.pdf`, bytes);
  return { bytes, prefix, params, pages, meta };
}

// Primary worked example: registry default 'CONFIDENTIAL'
const primary = await run('probe-default-confidential', 'CONFIDENTIAL');
await writeFile(`${FIX}agreement-confidential-header.pdf`, primary.bytes);

// Custom multi-word label from .scratch/tooltests (also proves no footer/second line)
await run('probe-custom-acme', 'ACME Legal - Confidential Draft 2026');
// Token-looking text stays LITERAL (no substitution in code)
await run('probe-token-literal', 'Page {page} of {total} {date}');
// Empty text falls back to 'DOC' in processor (String(values.text || 'DOC'))
await run('probe-empty-fallback-doc', '');
// Non-ASCII replaced with spaces by /[^\x20-\x7e]/g
await run('probe-non-ascii', 'Café — Draft');
// 64-char maximum (registry maxLength 64): does it stay on a 612 pt page at x=48?
const long64 = 'W'.repeat(64);
const longRun = await run('probe-64ch', long64);
console.log(`\n64-char rightEdge=${longRun.params[0].rightEdge} pageWidth=${longRun.params[0].width} overflow=${longRun.params[0].rightEdge > longRun.params[0].width}`);

console.log('\nSUMMARY');
console.log(JSON.stringify({
  inputBytes: inputBytes.length,
  primaryBytes: primary.bytes.length,
  primaryPrefix: primary.prefix,
  y: primary.params[0].y,
  x: primary.params[0].x,
}, null, 2));
