// Print normalized (top-left origin) bounding boxes of text items per page.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const dir = '.scratch/pdf-edge-corpus/files';
const names = process.argv.slice(2);
for (const name of names) {
  const bytes = new Uint8Array(await readFile(join(dir, `${name}.pdf`)));
  const task = getDocument({ data: bytes, useSystemFonts: true });
  const doc = await task.promise;
  for (let n = 1; n <= doc.numPages; n += 1) {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const text = await page.getTextContent();
    const items = text.items.flatMap((item) => {
      if (!('str' in item) || !item.str.trim()) return [];
      const [a, b, c, d, e, f] = item.transform;
      const [x1, y1] = vp.convertToViewportPoint(e, f);
      const [x2, y2] = vp.convertToViewportPoint(e + a * item.width, f + d * item.height);
      return [{
        str: item.str.trim().slice(0, 30),
        left: +(Math.min(x1, x2) / vp.width).toFixed(3),
        top: +(Math.min(y1, y2) / vp.height).toFixed(3),
        right: +(Math.max(x1, x2) / vp.width).toFixed(3),
        bottom: +(Math.max(y1, y2) / vp.height).toFixed(3),
      }];
    });
    console.log(JSON.stringify({ name, page: n, w: Math.round(vp.width), h: Math.round(vp.height), rotate: page.rotate, items }));
    page.cleanup();
  }
  await task.destroy();
}
