import fs from 'node:fs';

// Build minimal PDFs by hand with a correct xref table.
function buildPdf({ name, data }) {
  const chunks = [];
  const offs = [];
  const add = (s) => chunks.push(Buffer.isBuffer(s) ? s : Buffer.from(s, 'latin1'));
  const addObj = (n, body) => {
    offs[n] = chunks.reduce((a, c) => a + c.length, 0);
    add(`${n} 0 obj\n${body}\nendobj\n`);
  };

  const stream = Buffer.from(data, 'latin1');
  const hex = name.split('').map((ch) => ch.charCodeAt(0).toString(16).padStart(4, '0')).join('');

  add('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  addObj(1, '<< /Type /Catalog /Pages 2 0 R /Names << /EmbeddedFiles << /Names [ (' + name + ') 5 0 R ] >> >> >>');
  addObj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  addObj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << >> >>');
  addObj(5, '<< /Type /Filespec /F (' + name + ') /UF <FEFF' + hex + '> /EF << /F 6 0 R >> >>');
  addObj(6, `<< /Type /EmbeddedFile /Subtype /text#2Fplain /Length ${stream.length} >>\nstream\n` + stream.toString('latin1') + '\nendstream');

  const maxObj = 6;
  const xrefStart = chunks.reduce((a, c) => a + c.length, 0);
  let xref = `xref\n0 ${maxObj + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= maxObj; i += 1) {
    xref += offs[i] !== undefined ? `${String(offs[i]).padStart(10, '0')} 00000 n \n` : '0000000000 65535 f \n';
  }
  add(xref + `trailer\n<< /Size ${maxObj + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);
  return Buffer.concat(chunks);
}

const dat = 'hello attachment';
fs.writeFileSync('.scratch/pdf-audit/pdf-attachments/simple-attachment.pdf', buildPdf({ name: 'notes.txt', data: dat }));
fs.writeFileSync('.scratch/pdf-audit/pdf-attachments/long-name-attachment.pdf', buildPdf({ name: `${'very-long-attachment-name-'.repeat(5)}final.txt`, data: dat }));
console.log('built');
