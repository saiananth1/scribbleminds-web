import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const doc = await PDFDocument.load(await readFile(`${dir}/rotated.pdf`), { updateMetadata: false });
for (const [i, page] of doc.getPages().entries()) {
  const mb = page.getMediaBox();
  const contents = page.node.normalizedEntries().Contents;
  console.log(`--- page ${i + 1} media=${mb.width}x${mb.height} rotate=${page.getRotation().angle}`);
  if (!contents) { console.log('no contents'); continue; }
  for (let j = 0; j < contents.size(); j++) {
    const stream = contents.lookup(j);
    const raw = stream instanceof PDFRawStream ? inflateSync(stream.contents) : null;
    if (raw) console.log(raw.toString('latin1').slice(0, 500));
  }
}
