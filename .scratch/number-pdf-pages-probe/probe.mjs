// Probe mirroring src/tools/pdf/stamp-pdf.ts drawStamp() for kind='numbered'
// exactly: HelveticaBold, baseSize 12, black opacity 1, MARGIN_PRESETS
// close=12 standard=24 generous=40 pt, visibleBox intersection, rotation-aware.
// Also mirrors edit-pdf loadEditablePdf (updateMetadata:false) and
// pdf-files pdfStem naming: `${stem}-numbered.pdf`.
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const OUT = new URL('.', import.meta.url).pathname;
const PUB = new URL('../../public/examples/number-pdf-pages/', import.meta.url).pathname;
await mkdir(PUB, { recursive: true });

const MARGIN_PRESETS = { close: 12, standard: 24, generous: 40 };

function normalizeRotation(angle) {
  return ((angle % 360) + 360) % 360;
}
function visibleBox(page) {
  const crop = page.getCropBox();
  const media = page.getMediaBox();
  const x = Math.max(crop.x, media.x);
  const y = Math.max(crop.y, media.y);
  const width = Math.min(crop.x + crop.width, media.x + media.width) - x;
  const height = Math.min(crop.y + crop.height, media.y + media.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : media;
}

// Verbatim port of drawStamp (numbered branch) returning the draw params.
function stampParams(page, font, text, position = 'bottom-center', margin = 'standard') {
  const { x, y, width, height } = visibleBox(page);
  const rotation = normalizeRotation(page.getRotation().angle);
  const sideways = rotation === 90 || rotation === 270;
  const visualWidth = sideways ? height : width;
  const visualHeight = sideways ? width : height;
  const numbering = true;
  const baseSize = 12;
  const relativeAngle = 0;
  const angle = (relativeAngle * Math.PI) / 180;
  const widthAtUnitSize = font.widthOfTextAtSize(text, 1);
  const size = Math.min(baseSize, (visualWidth * 0.9) / widthAtUnitSize, visualHeight * 0.15);
  const halfWidth = font.widthOfTextAtSize(text, size) / 2;
  const fullWidth = halfWidth * 2;
  const inset = Math.min(MARGIN_PRESETS[margin] ?? MARGIN_PRESETS.standard, visualHeight * 0.1);
  const sideInset = Math.min(MARGIN_PRESETS[margin] ?? MARGIN_PRESETS.standard, visualWidth * 0.1);
  const [vertical, horizontal] = String(position).split('-');
  const rows = { top: visualHeight - inset - size, bottom: inset };
  const columns = {
    left: sideInset,
    center: visualWidth / 2 - halfWidth,
    right: visualWidth - sideInset - fullWidth,
  };
  const baseline = [columns[horizontal] ?? columns.center, rows[vertical] ?? rows.bottom];
  const [u, v] = baseline;
  const [dx, dy] = { 0: [u, v], 90: [width - v, u], 180: [width - u, height - v], 270: [v, height - u] }[rotation] ?? [u, v];
  return { text, size, x: x + dx, y: y + dy, rotate: rotation, color: [0, 0, 0], opacity: 1, inset, sideInset, width, height, visualWidth, visualHeight, fontWidth: fullWidth };
}

async function buildInput() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const headings = ['Exhibit A - first page', 'Exhibit A - second page', 'Exhibit A - third page'];
  for (const h of headings) {
    const page = pdf.addPage([612, 792]);
    page.drawText(h, { font, size: 18, x: 72, y: 700, color: rgb(0, 0, 0) });
    page.drawText('Body text sits well above the footer margin.', { font, size: 12, x: 72, y: 660, color: rgb(0, 0, 0) });
  }
  return pdf.save();
}

async function applyNumbering(inputBytes, { start, position, margin }) {
  const pdf = await PDFDocument.load(inputBytes, { updateMetadata: false, throwOnInvalidObject: true });
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const params = [];
  for (const [index, page] of pdf.getPages().entries()) {
    const text = String(Number(start) + index);
    const p = stampParams(page, font, text, position, margin);
    params.push(p);
    page.drawText(text, { font, size: p.size, x: p.x, y: p.y, rotate: degrees(p.rotate), color: rgb(0, 0, 0), opacity: 1 });
  }
  const bytes = await pdf.save();
  return { bytes, params, note: `Numbered ${pdf.getPageCount()} pages, ${start}–${start + pdf.getPageCount() - 1}.` };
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
await writeFile(`${OUT}exhibit-input.pdf`, inputBytes);
await writeFile(`${PUB}exhibit-input.pdf`, inputBytes);
console.log(`input exhibit-input.pdf bytes=${inputBytes.length} sha256=${createHash('sha256').update(inputBytes).digest('hex')}`);

async function run(label, opts, publishName) {
  const { bytes, params, note } = await applyNumbering(inputBytes, opts);
  const pages = await readBack(bytes);
  console.log(`\n=== ${label} start=${opts.start} position=${opts.position} margin=${opts.margin} ===`);
  console.log(`output filename=exhibit-numbered.pdf bytes=${bytes.length} note="${note}" sha256=${createHash('sha256').update(bytes).digest('hex')}`);
  for (let i = 0; i < pages.length; i++) {
    const stamp = pages[i].items.filter((it) => ['1','2','3','10','11','12'].includes(it.text));
    console.log(` page ${i+1} viewport=${pages[i].viewport.width}x${pages[i].viewport.height} drawParams=${JSON.stringify(params[i])}`);
    console.log(`  pdfjs items=${JSON.stringify(pages[i].items)} stamp=${JSON.stringify(stamp)}`);
  }
  if (publishName) await writeFile(`${PUB}${publishName}`, bytes);
  await writeFile(`${OUT}${label}.pdf`, bytes);
  return { bytes, params, pages, note };
}

// Primary worked example: defaults (bottom-center, standard, start 1)
const primary = await run('probe-defaults-bottom-center', { start: 1, position: 'bottom-center', margin: 'standard' }, 'exhibit-numbered.pdf');
// Start-offset example
const offset = await run('probe-offset-start10-bottom-right', { start: 10, position: 'bottom-right', margin: 'generous' });
// Close margin top-left contrast
const topl = await run('probe-top-left-close', { start: 1, position: 'top-left', margin: 'close' });

console.log('\nSUMMARY');
console.log(JSON.stringify({ primaryBytes: primary.bytes.length, offsetBytes: offset.bytes.length, toplBytes: topl.bytes.length }, null, 2));
