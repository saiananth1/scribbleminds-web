import { mkdir, writeFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFDict, PDFRawStream, PDFArray, PDFNumber } from 'pdf-lib';
import jpeg from 'jpeg-js';
import sharp from 'sharp';

const out = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/extract-pdf-images/fixtures';
await mkdir(out, { recursive: true });

function rgbJpeg(width, height, seed) {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      data[i] = (x * 7 + seed * 31) % 256;
      data[i + 1] = (y * 11 + seed * 17) % 256;
      data[i + 2] = (x * y + seed * 53) % 256;
      data[i + 3] = 255;
    }
  }
  return jpeg.encode({ width, height, data }, 80).data;
}

async function grayJpeg(width, height) {
  const raw = Buffer.alloc(width * height);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 13) % 256;
  return sharp(raw, { raw: { width, height, channels: 1 } }).jpeg({ quality: 80 }).toBuffer();
}

async function cmykJpeg(width, height) {
  const raw = Buffer.alloc(width * height * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 5) % 256;
  return sharp(raw, { raw: { width, height, channels: 3 } }).toColourspace('cmyk').jpeg({ quality: 80 }).toBuffer();
}

// 1) multi-jpeg.pdf: 3 distinct JPEGs (2 RGB + 1 gray), reused across 2 pages.
{
  const pdf = await PDFDocument.create();
  const a = await pdf.embedJpg(new Uint8Array(rgbJpeg(64, 40, 1)));
  const b = await pdf.embedJpg(new Uint8Array(await grayJpeg(32, 16)));
  const c = await pdf.embedJpg(new Uint8Array(rgbJpeg(100, 60, 3)));
  for (let p = 0; p < 2; p++) {
    const page = pdf.addPage([300, 200]);
    page.drawImage(a, { x: 10, y: 10, width: 64, height: 40 });
    page.drawImage(b, { x: 90, y: 10, width: 32, height: 16 });
    page.drawImage(c, { x: 10, y: 90, width: 100, height: 60 });
  }
  await writeFile(`${out}/multi-jpeg.pdf`, await pdf.save());
  console.log('multi-jpeg.pdf originals:', [a, b, c].map((i) => i.ref.toString()));
}

// 2) thirty-jpegs.pdf and thirty-one-jpegs.pdf
for (const count of [30, 31]) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([600, 600]);
  for (let n = 0; n < count; n++) {
    const img = await pdf.embedJpg(new Uint8Array(rgbJpeg(8, 8, n + 1)));
    page.drawImage(img, { x: (n % 10) * 12, y: Math.floor(n / 10) * 12, width: 8, height: 8 });
  }
  await writeFile(`${out}/${count === 30 ? 'thirty' : 'thirty-one'}-jpegs.pdf`, await pdf.save());
}

// 3) nested-form.pdf: JPEG inside a Form XObject's own resources.
{
  const pdf = await PDFDocument.create();
  const img = await pdf.embedJpg(new Uint8Array(rgbJpeg(40, 30, 9)));
  const context = pdf.context;
  const formStream = `q 40 0 0 30 0 0 cm /Photo Do Q`;
  const formDict = context.obj({
    Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 40, 30],
    Resources: { XObject: { Photo: img.ref } },
  });
  const form = PDFRawStream.of(formDict, new TextEncoder().encode(formStream));
  const formRef = context.register(form);
  const page = pdf.addPage([200, 200]);
  const resources = page.node.Resources();
  let xobjects = resources.lookup(PDFName.of('XObject'));
  if (!(xobjects instanceof PDFDict)) { xobjects = context.obj({}); resources.set(PDFName.of('XObject'), xobjects); }
  xobjects.set(PDFName.of('Fm0'), formRef);
  await writeFile(`${out}/nested-form.pdf`, await pdf.save());
}

// 4) masked-jpeg.pdf, cmyk-jpeg.pdf, decode-jpeg.pdf (post-processed after save)
async function patchFirstImage(pdfBytes, patch) {
  const doc = await PDFDocument.load(pdfBytes, { updateMetadata: false });
  for (const page of doc.getPages()) {
    const xobjects = page.node.Resources()?.lookup(PDFName.of('XObject'));
    if (!(xobjects instanceof PDFDict)) continue;
    for (const [, ref] of xobjects.entries()) {
      const obj = doc.context.lookup(ref);
      if (obj instanceof PDFRawStream && obj.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image')) {
        patch(obj.dict, doc);
        return await doc.save();
      }
    }
  }
  throw new Error('no image to patch');
}
{
  const pdf = await PDFDocument.create();
  const img = await pdf.embedJpg(new Uint8Array(rgbJpeg(24, 24, 4)));
  pdf.addPage([100, 100]).drawImage(img, { x: 5, y: 5, width: 24, height: 24 });
  let bytes = await pdf.save();
  bytes = await patchFirstImage(bytes, (dict, doc) => dict.set(PDFName.of('SMask'), doc.context.obj({ Type: 'XObject', Subtype: 'Image', Width: 2, Height: 2, BitsPerComponent: 8, ColorSpace: 'DeviceGray', Filter: 'FlateDecode', Length: 4 })));
  await writeFile(`${out}/masked-jpeg.pdf`, bytes);
}
{
  const pdf = await PDFDocument.create();
  const img = await pdf.embedJpg(new Uint8Array(await cmykJpeg(24, 24)));
  pdf.addPage([100, 100]).drawImage(img, { x: 5, y: 5, width: 24, height: 24 });
  let bytes = await pdf.save();
  bytes = await patchFirstImage(bytes, (dict) => dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceCMYK')));
  await writeFile(`${out}/cmyk-jpeg.pdf`, bytes);
}
{
  const pdf = await PDFDocument.create();
  const img = await pdf.embedJpg(new Uint8Array(rgbJpeg(24, 24, 5)));
  pdf.addPage([100, 100]).drawImage(img, { x: 5, y: 5, width: 24, height: 24 });
  let bytes = await pdf.save();
  bytes = await patchFirstImage(bytes, (dict, doc) => dict.set(PDFName.of('Decode'), doc.context.obj([1, 0, 1, 0, 1, 0])));
  await writeFile(`${out}/decode-jpeg.pdf`, bytes);
}

// 5) hundred-one-pages.pdf with one JPEG per page.
{
  const pdf = await PDFDocument.create();
  const img = await pdf.embedJpg(new Uint8Array(rgbJpeg(16, 16, 7)));
  for (let n = 0; n < 101; n++) pdf.addPage([100, 100]).drawImage(img, { x: 5, y: 5, width: 16, height: 16 });
  await writeFile(`${out}/hundred-one-pages.pdf`, await pdf.save());
}

console.log('fixtures written to', out);
