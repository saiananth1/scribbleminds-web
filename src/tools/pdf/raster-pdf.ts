import type { PDFDocument } from 'pdf-lib';
import { encodeCanvas } from './canvas';
import type { LocalPdf } from './local-pdf';

export interface RedactionRegion {
  left: number;
  top: number;
  width: number;
  height: number;
}

export async function addRasterPage(output: PDFDocument, source: LocalPdf, pageNumber: number,
  signal: AbortSignal, regions: readonly RedactionRegion[] = []) {
  const size = await source.pageSize(pageNumber);
  const rendered = await source.renderPage(pageNumber, {
    scale: 2,
    maxSide: 4_000,
    maxPixels: 16_000_000,
    signal,
  });
  const { canvas } = rendered;
  try {
    if (regions.length) {
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#000';
      for (const { left, top, width, height } of regions) {
        const x = Math.floor(left * canvas.width) - 2;
        const y = Math.floor(top * canvas.height) - 2;
        const right = Math.ceil((left + width) * canvas.width) + 2;
        const bottom = Math.ceil((top + height) * canvas.height) + 2;
        context.fillRect(x, y, right - x, bottom - y);
      }
    }
    // Encode the pixels after redaction. The source PDF and its images are never copied into the output.
    const image = await encodeCanvas(canvas, regions.length ? 'image/png' : 'image/jpeg', 0.92);
    const bytes = await image.arrayBuffer();
    const embedded = regions.length ? await output.embedPng(bytes) : await output.embedJpg(bytes);
    signal.throwIfAborted();
    output.addPage([size.width, size.height]).drawImage(embedded, { x: 0, y: 0, ...size });
  } finally {
    rendered.release();
  }
}
