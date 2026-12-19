import { PDFDocument } from 'pdf-lib';
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const OUT = '.scratch/pdf-audit/pdf-margins/out';

async function renderPage(pdfPath, pageIndex, tag) {
  const doc = await PDFDocument.load(await readFile(pdfPath), { ignoreEncryption: true, updateMetadata: false });
  const single = await PDFDocument.create();
  const [page] = await single.copyPages(doc, [pageIndex]);
  single.addPage(page);
  const pdfOut = `${OUT}/${tag}.pdf`;
  await writeFile(pdfOut, await single.save());
  execFileSync('sips', ['-s', 'format', 'png', pdfOut, '--out', `${OUT}/${tag}.png`], { stdio: 'ignore' });
  const img = sharp(`${OUT}/${tag}.png`);
  const meta = await img.metadata();
  return { png: `${OUT}/${tag}.png`, width: meta.width, height: meta.height };
}

function padBox(b) { return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; }

async function compare(srcPdf, outPdf, pageIndex, marginPt, tag) {
  const srcDoc = await PDFDocument.load(await readFile(srcPdf), { ignoreEncryption: true, updateMetadata: false });
  const srcBox = padBox(srcDoc.getPages()[pageIndex].getMediaBox());
  const srcRot = srcDoc.getPages()[pageIndex].getRotation().angle;
  const src = await renderPage(srcPdf, pageIndex, `${tag}-src`);
  const out = await renderPage(outPdf, pageIndex, `${tag}-out`);
  const outDoc = await PDFDocument.load(await readFile(outPdf), { ignoreEncryption: true, updateMetadata: false });
  const outBox = padBox(outDoc.getPages()[pageIndex].getMediaBox());
  const outRot = outDoc.getPages()[pageIndex].getRotation().angle;
  const outAnnots = outDoc.getPages()[pageIndex].node.Annots()?.size?.() ?? 0;
  const srcAnnots = srcDoc.getPages()[pageIndex].node.Annots()?.size?.() ?? 0;
  const result = {
    tag, page: pageIndex + 1,
    srcBox, srcRot, srcRender: `${src.width}x${src.height}`, srcAnnots,
    outBox, outRot, outRender: `${out.width}x${out.height}`, outAnnots,
  };
  if (src.width && out.width && out.height >= src.height && out.width >= src.width) {
    // crop the margin from the rendered output and compare with the source render
    const mx = Math.round(marginPt);
    const my = Math.round(marginPt);
    const a = await sharp(src.png).raw().toBuffer({ resolveWithObject: true });
    const b = await sharp(out.png).extract({ left: mx, top: my, width: Math.min(src.width, out.width - mx), height: Math.min(src.height, out.height - my) }).raw().toBuffer({ resolveWithObject: true });
    const w = Math.min(a.info.width, b.info.width);
    const h = Math.min(a.info.height, b.info.height);
    let diff = 0; let n = 0;
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
      for (let c = 0; c < 3; c++) {
        const ia = (y * a.info.width + x) * a.info.channels + c;
        const ib = (y * b.info.width + x) * b.info.channels + c;
        diff += Math.abs(a.data[ia] - b.data[ib]); n++;
      }
    }
    result.meanPixelDiff = +(diff / n).toFixed(2);
  }
  console.log(JSON.stringify(result));
}

await compare('.scratch/pdf-edge-corpus/files/rotated.pdf', `${OUT}/rotated-margined.pdf`, 1, 28.346, 'rotated-p2');
await compare('.scratch/pdf-edge-corpus/files/rotated.pdf', `${OUT}/rotated-margined.pdf`, 2, 28.346, 'rotated-p3');
await compare('.scratch/pdf-edge-corpus/files/acroform.pdf', `${OUT}/acroform-margined.pdf`, 0, 28.346, 'acroform-p1');
await compare('.scratch/pdf-edge-corpus/files/attachment.pdf', `${OUT}/attachment-margined.pdf`, 0, 28.346, 'attachment-p1');
await compare('.scratch/pdf-edge-corpus/files/simple-3p.pdf', `${OUT}/simple-3p-margined.pdf`, 0, 0, 'simple-p1-m0');
