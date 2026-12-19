import { readFile, writeFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFDict, PDFRawStream } from 'pdf-lib';

const root = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/extract-pdf-images';
const base = await PDFDocument.load(await readFile(`${root}/fixtures/multi-jpeg.pdf`), { updateMetadata: false });

// 1) A DCTDecode stream with one trailing byte after EOI.
{
  const pdf = await PDFDocument.load(await readFile(`${root}/fixtures/multi-jpeg.pdf`), { updateMetadata: false });
  let done = false;
  for (const page of pdf.getPages()) {
    const xo = page.node.Resources()?.lookup(PDFName.of('XObject'));
    if (!(xo instanceof PDFDict)) continue;
    for (const [, ref] of xo.entries()) {
      const obj = pdf.context.lookup(ref);
      if (!done && obj instanceof PDFRawStream && obj.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image')) {
        const padded = new Uint8Array(obj.getContents().length + 1);
        padded.set(obj.getContents());
        padded[padded.length - 1] = 0x00;
        pdf.context.assign(ref, PDFRawStream.of(obj.dict, padded));
        done = true;
      }
    }
  }
  await writeFile(`${root}/fixtures/padded-jpeg.pdf`, await pdf.save());
  console.log('padded-jpeg.pdf written, patched:', done);
}

// 2) Resources moved from each page to the Pages tree (legal inheritance).
{
  const pdf = await PDFDocument.load(await readFile(`${root}/fixtures/multi-jpeg.pdf`), { updateMetadata: false });
  const pagesNode = pdf.catalog.lookup(PDFName.of('Pages'), PDFDict);
  const inherited = pdf.context.obj({});
  const xobjects = pdf.context.obj({});
  for (const page of pdf.getPages()) {
    const res = page.node.Resources();
    const xo = res?.lookup(PDFName.of('XObject'));
    if (xo instanceof PDFDict) for (const [k, v] of xo.entries()) xobjects.set(k, v);
    page.node.delete(PDFName.of('Resources'));
  }
  inherited.set(PDFName.of('XObject'), xobjects);
  pagesNode.set(PDFName.of('Resources'), inherited);
  await writeFile(`${root}/fixtures/inherited-resources.pdf`, await pdf.save());
  console.log('inherited-resources.pdf written');
}
