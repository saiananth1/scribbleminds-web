import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFDict, PDFRawStream } from 'pdf-lib';
import sharp from 'sharp';

const root = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/extract-pdf-images';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';

async function storedJpegs(pdfPath) {
  const pdf = await PDFDocument.load(await readFile(pdfPath), { updateMetadata: false });
  const seen = new Set();
  const out = [];
  const walk = (resources) => {
    const xo = resources?.lookup(PDFName.of('XObject'));
    if (!(xo instanceof PDFDict)) return;
    for (const [, ref] of xo.entries()) {
      const obj = pdf.context.lookup(ref);
      if (!(obj instanceof PDFRawStream) || seen.has(obj)) continue;
      seen.add(obj);
      const subtype = obj.dict.lookup(PDFName.of('Subtype'));
      if (subtype === PDFName.of('Form')) {
        const res = obj.dict.lookup(PDFName.of('Resources'));
        if (res instanceof PDFDict) walk(res);
        continue;
      }
      if (subtype !== PDFName.of('Image')) continue;
      const filter = obj.dict.lookup(PDFName.of('Filter'));
      if (filter && filter.toString() === '/DCTDecode') out.push(Buffer.from(obj.getContents()));
    }
  };
  for (const page of pdf.getPages()) walk(page.node.Resources());
  return out;
}

// images.pdf: stored JPEG vs extracted download
const stored = await storedJpegs(`${corpus}/images.pdf`);
const downloaded = await readFile(`${root}/downloads/images.pdf/images-image-1.jpg`);
console.log('images.pdf stored DCT streams:', stored.length, 'download bytes equal stored:', Buffer.compare(stored[0], downloaded) === 0);
const meta = await sharp(downloaded).metadata();
console.log('images.pdf download decodes with sharp:', meta.format, meta.width, 'x', meta.height);

// multi-jpeg.pdf: stored JPEGs vs downloads (order may differ; compare as multisets)
const storedMulti = await storedJpegs(`${root}/fixtures/multi-jpeg.pdf`);
const downloadsMulti = await Promise.all(['multi-jpeg-image-1.jpg', 'multi-jpeg-image-2.jpg', 'multi-jpeg-image-3.jpg'].map((n) => readFile(`${root}/downloads/controls/${n}`)));
const storedSet = storedMulti.map((b) => b.toString('base64')).sort();
const downloadSet = downloadsMulti.map((b) => b.toString('base64')).sort();
console.log('multi-jpeg stored:', storedMulti.length, 'downloads:', downloadsMulti.length, 'same byte multiset:', JSON.stringify(storedSet) === JSON.stringify(downloadSet));
for (const [i, bytes] of downloadsMulti.entries()) {
  const m = await sharp(bytes).metadata();
  console.log(`  multi download ${i + 1}: ${m.format} ${m.width}x${m.height} space=${m.space}`);
}

// zip entries decode
const { unzipEntries } = await import('./helpers.mjs');
const zip = unzipEntries(await readFile(`${root}/downloads/controls/multi-jpeg-pages.zip`));
for (const entry of zip) {
  const m = await sharp(Buffer.from(entry.data)).metadata();
  console.log(`  zip ${entry.name}: ${m.format} ${m.width}x${m.height}`);
}
