import { readFileSync, readdirSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const dir = '.scratch/pdf-edge-corpus/files';
for (const name of readdirSync(dir).filter((n) => n.endsWith('.pdf')).sort()) {
  try {
    const bytes = readFileSync(`${dir}/${name}`);
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    const raw = bytes.toString('latin1');
    const hasXmp = /<x:xmpmeta|<rdf:RDF/.test(raw);
    console.log(JSON.stringify({
      name,
      pages: doc.getPageCount(),
      encrypted: doc.isEncrypted,
      title: doc.getTitle(),
      author: doc.getAuthor(),
      subject: doc.getSubject(),
      keywords: doc.getKeywords(),
      creator: doc.getCreator(),
      producer: doc.getProducer(),
      xmp: hasXmp,
    }));
  } catch (err) {
    console.log(JSON.stringify({ name, error: String(err).slice(0, 120) }));
  }
}
