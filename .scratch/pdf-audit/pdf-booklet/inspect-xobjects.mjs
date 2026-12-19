import fs from 'node:fs';
import { PDFDocument, PDFName, PDFDict } from 'pdf-lib';

for (const f of process.argv.slice(2)) {
  const doc = await PDFDocument.load(fs.readFileSync(f), { ignoreEncryption: true, updateMetadata: false });
  console.log(`\n=== ${f}: ${doc.getPageCount()} pages`);
  doc.getPages().forEach((page, i) => {
    const res = page.node.Resources();
    const xo = res?.lookup(PDFName.of('XObject'));
    const entries = xo instanceof PDFDict ? xo.entries() : [];
    const desc = entries.map(([name, ref]) => {
      const obj = doc.context.lookup(ref);
      const sub = obj?.dict?.lookup?.(PDFName.of('Subtype'))?.toString() ?? obj?.toString?.().slice(0, 30) ?? '?';
      const bbox = obj?.dict?.lookup?.(PDFName.of('BBox'))?.toString() ?? '';
      return `${name.toString()}:${sub}${bbox ? ' ' + bbox : ''}`;
    });
    console.log(`  sheet ${i + 1}: ${desc.join(' | ') || '(no xobjects)'}`);
  });
}
