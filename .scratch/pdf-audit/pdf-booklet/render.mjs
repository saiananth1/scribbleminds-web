import fs from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';

GlobalWorkerOptions.workerSrc = new URL('../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;

export async function renderPage(pdfBytes, pageNumber, outPath, scale = 2) {
  const task = getDocument({ data: new Uint8Array(pdfBytes), disableWorkerRendering: true });
  const doc = await task.promise;
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const context = canvas.getContext('2d');
  await page.render({ canvasContext: context, viewport, canvas }).promise;
  fs.writeFileSync(outPath, canvas.toBuffer('image/png'));
  await task.destroy();
  return { width: viewport.width, height: viewport.height, rotate: page.rotate };
}

if (process.argv[1]?.endsWith('render.mjs')) {
  const [pdf, pageNo, out] = process.argv.slice(2);
  const info = await renderPage(fs.readFileSync(pdf), Number(pageNo), out);
  console.log(JSON.stringify(info), '->', out);
}
