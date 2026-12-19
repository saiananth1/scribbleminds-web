// Builds a shared edge-case corpus for the 71-PDF-tool audit.
// Run: node .scratch/pdf-edge-corpus/build.mjs
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'files');
await mkdir(out, { recursive: true });
const save = async (name, doc) => {
  await writeFile(path.join(out, name), await doc.save());
  console.log('wrote', name);
};

const fontPage = (doc, font, text, size = 24) => {
  const page = doc.addPage([612, 792]);
  page.drawText(text, { x: 40, y: 700, size, font });
  return page;
};

// 1. simple 3-page text
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 3; i++) fontPage(doc, font, `Simple page ${i}`, 28);
  await save('simple-3p.pdf', doc);
}

// 2. mixed page sizes + landscape
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  for (const [w, h] of [[612, 792], [595, 842], [612, 1008], [792, 612], [420, 595]]) {
    const page = doc.addPage([w, h]);
    page.drawText(`Mixed size ${w}x${h}`, { x: 30, y: h - 40, size: 18, font });
  }
  await save('mixed-sizes.pdf', doc);
}

// 3. rotated pages
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  for (const angle of [0, 90, 180, 270]) {
    const page = doc.addPage([612, 792]);
    page.setRotation({ type: 'degrees', angle });
    page.drawText(`Rotated ${angle} deg - TOP MARKER`, { x: 40, y: 740, size: 16, font });
  }
  await save('rotated.pdf', doc);
}

// 4. pages with embedded JPEG + PNG images
{
  const doc = await PDFDocument.create();
  const jpg = await doc.embedJpg(await import('node:fs/promises').then(fs => fs.readFile(new URL('../../tests/fixtures/image-tools/rgb.jpg', import.meta.url))));
  const png = await doc.embedPng(await import('node:fs/promises').then(fs => fs.readFile(new URL('../../tests/fixtures/red-and-transparent.png', import.meta.url))));
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p1 = doc.addPage([612, 792]);
  p1.drawText('Page with JPEG', { x: 40, y: 740, size: 18, font });
  p1.drawImage(jpg, { x: 60, y: 300, width: 400, height: 300 });
  const p2 = doc.addPage([612, 792]);
  p2.drawText('Page with PNG', { x: 40, y: 740, size: 18, font });
  p2.drawImage(png, { x: 100, y: 300, width: 300, height: 300 });
  await save('images.pdf', doc);
}

// 5. table-heavy pages
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Courier);
  for (let p = 1; p <= 2; p++) {
    const page = doc.addPage([612, 792]);
    page.drawText(`Quarterly table page ${p}`, { x: 40, y: 750, size: 16, font });
    let y = 700;
    for (let row = 0; row < 18; row++) {
      page.drawText(`Row ${String(row).padStart(2, '0')} | 1,234.56 | 78.9% | ok`, { x: 40, y, size: 12, font });
      y -= 24;
    }
  }
  await save('tables.pdf', doc);
}

// 6. AcroForm fields
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([612, 792]);
  page.drawText('Fillable form', { x: 40, y: 740, size: 20, font });
  const form = doc.getForm();
  const name = form.createTextField('person.name');
  name.setText('Ada Lovelace');
  name.addToPage(page, { x: 40, y: 660, width: 240, height: 24 });
  const agree = form.createCheckBox('person.agree');
  agree.check();
  agree.addToPage(page, { x: 40, y: 620, width: 18, height: 18 });
  const choice = form.createDropdown('person.country');
  choice.addOptions(['UK', 'US', 'IN']);
  choice.select('UK');
  choice.addToPage(page, { x: 40, y: 580, width: 180, height: 22 });
  await save('acroform.pdf', doc);
}

// 7. attachment
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  fontPage(doc, font, 'PDF with attachment');
  await doc.attach(Buffer.from('hello attachment'), 'notes.txt', { mimeType: 'text/plain' });
  await save('attachment.pdf', doc);
}

// 8. scanned-looking image-only page
{
  const doc = await PDFDocument.create();
  const png = await doc.embedPng(await import('node:fs/promises').then(fs => fs.readFile(new URL('../../tests/fixtures/image-tools/scene.png', import.meta.url))));
  const page = doc.addPage([612, 792]);
  page.drawImage(png, { x: 36, y: 96, width: 540, height: 600 });
  await save('scanned.pdf', doc);
}

// 9. one page and 12 pages
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  fontPage(doc, font, 'Single page');
  await save('one-page.pdf', doc);
}
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 12; i++) fontPage(doc, font, `Page ${i} of 12`, 18);
  await save('twelve-pages.pdf', doc);
}

// 10. 60 pages for pagination/perf
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 60; i++) fontPage(doc, font, `Page ${i} of 60`, 14);
  await save('sixty-pages.pdf', doc);
}

// 11. blank pages mixed in
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  fontPage(doc, font, 'Text page 1');
  doc.addPage([612, 792]);
  fontPage(doc, font, 'Text page 3');
  doc.addPage([612, 792]);
  await save('blank-mixed.pdf', doc);
}

// 12. corrupt + zero-byte
{
  const doc = await PDFDocument.create();
  const bytes = await doc.save();
  await writeFile(path.join(out, 'corrupt.pdf'), bytes.subarray(0, Math.floor(bytes.length / 3)));
  await writeFile(path.join(out, 'zero-byte.pdf'), new Uint8Array());
  await writeFile(path.join(out, 'not-a-pdf.pdf'), 'This is plain text, not a PDF.\n');
}
// 13. protected fixture
await copyFile(new URL('../../tests/fixtures/protected.pdf', import.meta.url), path.join(out, 'protected.pdf'));

// CSVs
const csv = (name, body) => writeFile(path.join(out, name), body).then(() => console.log('wrote', name));
await csv('quoted-multiline.csv', 'name,notes,amount\n"Ada","Line one\nLine two","1,234.50"\n"Grace",plain,99\n');
await csv('semicolon.csv', 'name;qty;price\nWidget;2;9,99\nGadget;5;19,50\n');
await csv('bom.csv', '\uFEFFcol1,col2\nx,y\n');
await csv('wide-200.csv', `${Array.from({ length: 200 }, (_, i) => `c${i}`).join(',')}\n${Array.from({ length: 200 }, (_, i) => i).join(',')}\n`);
await csv('unicode.csv', 'name,city\nZoë,東京\n🇮🇳,München\n');
await csv('ragged.csv', 'a,b,c\n1,2\n3,4,5,6\n');
await csv('empty.csv', '');

// HTML / TXT / MD
await writeFile(path.join(out, 'rich.html'), `<!doctype html><html><head><title>Rich</title><script>alert('xss')</script></head><body><h1>Report</h1><table border="1"><tr><th>Item</th><th>Qty</th><th>Total</th></tr><tr><td>Widget</td><td>2</td><td>19.98</td></tr></table><img src="x" onerror="alert(1)"><p>Unicode: 日本語 café 🍀</p></body></html>`);
await writeFile(path.join(out, 'unicode.txt'), 'Héllo wörld\n日本語のテキスト\nEmoji 🍀 🚀\nRTL: مرحبا שלום\n');
await writeFile(path.join(out, 'complex.md'), '# Title\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n- item\n  - nested\n\n```js\nconsole.log("<code>")\n```\n\n> quote\n\n[link](https://example.com)\n');
console.log('corpus ready at', out);
