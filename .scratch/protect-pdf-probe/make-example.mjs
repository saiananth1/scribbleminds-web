import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { writeFile } from 'node:fs/promises';
import { mkdir } from 'node:fs/promises';

const pdf = await PDFDocument.create();
pdf.setTitle('Sample statement');
pdf.setCreator('Scribbleminds protect-pdf example');
const helv = await pdf.embedFont(StandardFonts.Helvetica);
const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
const page = pdf.addPage([612, 792]);
page.drawText('Sample statement', { x: 72, y: 700, size: 24, font: bold, color: rgb(0.02, 0.11, 0.17) });
page.drawText('Account holder: Example Reader', { x: 72, y: 660, size: 13, font: helv });
page.drawText('Balance shown for the demo: 42.00', { x: 72, y: 636, size: 13, font: helv });
page.drawText('This synthetic file holds no real account data.', { x: 72, y: 612, size: 13, font: helv });
const bytes = await pdf.save();
await mkdir(new URL('../../public/examples/protect-pdf/', import.meta.url), { recursive: true });
await writeFile(new URL('../../public/examples/protect-pdf/sample-statement.pdf', import.meta.url), bytes);
console.log('wrote sample-statement.pdf', bytes.length);
