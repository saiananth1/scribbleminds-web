import fs from 'node:fs';
import path from 'node:path';

// Minimal valid one-page-per-string PDF writer (same approach as tests/tooltests).
function writePdf(filePath, pagesText) {
  const objects = [];
  const pageIds = [];
  const contentIds = [];
  let nextId = 4;
  for (let i = 0; i < pagesText.length; i++) { pageIds.push(nextId++); contentIds.push(nextId++); }
  objects.push(`<< /Type /Catalog /Pages 2 0 R >>`);
  objects.push(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pagesText.length} >>`);
  objects.push(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`);
  pagesText.forEach((text, i) => {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentIds[i]} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    const safe = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const stream = `BT /F1 14 Tf 56 760 Td (${safe}) Tj ET`;
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let out = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, out);
}

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-html/fixtures';
writePdf(path.join(dir, 'injection.pdf'), [
  '<script>alert("xss")</script> & <b>bold</b> "double" \'single\' </title>',
  'A &amp; B &lt; C > D',
]);
console.log('wrote', path.join(dir, 'injection.pdf'));
