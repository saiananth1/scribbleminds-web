import { PDFDocument } from 'pdf-lib';
import fs from 'node:fs';
import path from 'node:path';

const dir = '.scratch/pdf-edge-corpus/files';
for (const name of fs.readdirSync(dir).sort()) {
  if (!name.endsWith('.pdf')) continue;
  const p = path.join(dir, name);
  const bytes = fs.readFileSync(p);
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    const raw = new TextDecoder('latin1').decode(bytes);
    const fonts = [...new Set(raw.match(/\/BaseFont\s*\/([^\s/<>\[\]]+)/g) ?? [])].map(s => s.replace('/BaseFont','').trim());
    let att = 0;
    try {
      const names = doc.catalog.lookup('Names');
      const emb = names?.lookup('EmbeddedFiles');
      const arr = emb?.lookup('Names');
      if (arr) att = Math.floor(arr.size() / 2);
    } catch {}
    console.log(`${name}: pages=${doc.getPageCount()} encrypted=${doc.isEncrypted} size=${bytes.length} fonts=[${fonts.join(', ')}] attachments=${att}`);
  } catch (e) {
    console.log(`${name}: ERROR ${e.message.split('\n')[0]} size=${bytes.length}`);
  }
}
