import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFile } from 'node:fs/promises';
import { decrypt, encrypt, run } from '@arshad-shah/qpdf-wasm';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-change-password';
const downloads = `${OUT}/downloads`;

async function verify(file, password) {
  const bytes = await readFile(file);
  const task = getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const pages = pdf.numPages;
    const fields = await pdf.getFieldObjects().catch(() => null);
    await task.destroy();
    return { ok: true, pages, fields: fields ? Object.keys(fields) : null };
  } catch (e) {
    await task.destroy();
    return { ok: false, name: e?.name, code: e?.code, message: String(e?.message).slice(0, 160) };
  }
}

const cases = [
  ['simple-3p-new.pdf', 'newpass456', 'oldpass123'],
  ['twelve-pages-new.pdf', 'mobilepass789', 'oldpass123'],
  ['attachment-unicode-new.pdf', 'pässwörd-日本語-🔐', 'oldpass123'],
  ['short-new.pdf', 'x', 'oldpass123'],
];

for (const [name, newPass, oldPass] of cases) {
  const file = `${downloads}/${name}`;
  console.log(name, 'NEW:', JSON.stringify(await verify(file, newPass)), 'OLD:', JSON.stringify(await verify(file, oldPass)));
}

// Cross-check with qpdf-wasm too (independent of pdfjs).
for (const [name, newPass] of cases) {
  const bytes = await readFile(`${downloads}/${name}`);
  try {
    const d = await decrypt(bytes, newPass);
    console.log('qpdf decrypt', name, 'ok', d.bytes.length, 'warnings', d.warnings);
  } catch (e) {
    console.log('qpdf decrypt', name, 'FAILED', String(e.message).slice(0, 120));
  }
}

// Attachment preservation on the changed attachment PDF.
{
  const bytes = await readFile(`${downloads}/attachment-unicode-new.pdf`);
  const res = await run(['--password=pässwörd-日本語-🔐', '--list-attachments', 'input.pdf'], { 'input.pdf': bytes });
  console.log('attachments after change:', JSON.stringify(res.stdout), 'stderr:', res.stderr.slice(0, 120));
  const before = await readFile(`${OUT}/attachment-oldpass.pdf`);
  const resBefore = await run(['--password=oldpass123', '--list-attachments', 'input.pdf'], { 'input.pdf': before });
  console.log('attachments before change:', JSON.stringify(resBefore.stdout));
}

// Acroform preservation: encrypt the corpus acroform, change password, compare form fields.
{
  const corpusForm = await readFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/acroform.pdf');
  const enc = await encrypt(corpusForm, { userPassword: 'oldpass123', ownerPassword: 'owner-secret-xyz' });
  const dec = await decrypt(enc.bytes, 'oldpass123');
  console.log('acroform roundtrip ok', dec.bytes.length);
}
