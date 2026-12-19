import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';

const out = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-ocr';

function scanSvg(lines) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1275" height="1650">
    <rect width="1275" height="1650" fill="#f7f5ef"/>
    <g font-family="Helvetica, Arial, sans-serif" fill="#1a1a1a">
      ${lines.map(([text, size, y, weight = 'normal']) => `<text x="120" y="${y}" font-size="${size}" font-weight="${weight}">${text}</text>`).join('\n')}
    </g>
  </svg>`;
}

const invoiceLines = [
  ['SCANNED INVOICE SAMPLE', 56, 170, 'bold'],
  ['LeafyPixels Plant Shop', 34, 260],
  ['Invoice number: 1482', 36, 360],
  ['Date: March 14, 2026', 36, 430],
  ['Monstera deliciosa   $ 12.50', 34, 560],
  ['Snake plant          $ 19.75', 34, 630],
  ['Total: 32 dollars 25', 42, 760, 'bold'],
  ['Thank you for your business', 32, 880],
];

async function scanPng(lines) {
  return sharp(Buffer.from(scanSvg(lines))).png().toBuffer();
}

async function makePdf(path, pages) {
  const pdf = await PDFDocument.create();
  for (const page of pages) {
    const embedded = await pdf.embedPng(page);
    const pdfPage = pdf.addPage([612, 792]);
    if (page) {
      pdfPage.drawImage(embedded, { x: 0, y: 0, width: 612, height: 792 });
    }
  }
  await writeFile(path, await pdf.save());
}

const textPng = await scanPng(invoiceLines);
const blankPng = await sharp({ create: { width: 1275, height: 1650, channels: 3, background: '#ffffff' } }).png().toBuffer();

await makePdf(`${out}/fixture-scan-text-1p.pdf`, [textPng]);
await makePdf(`${out}/fixture-scan-text-2p.pdf`, [textPng, textPng]);
await makePdf(`${out}/fixture-scan-mixed.pdf`, [textPng, blankPng]);
console.log('fixtures written');
