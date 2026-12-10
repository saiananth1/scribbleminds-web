import type { PDFDocument } from 'pdf-lib';
import { encodeCanvas } from './canvas';
import type { LocalPdf } from './local-pdf';

export interface RedactionRegion {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface RasterPageOptions {
  /** Long-edge cap in pixels for the rendered page image. Defaults to 4000. */
  maxSide?: number;
  /** JPEG quality for the embedded page image. Defaults to 0.92. */
  quality?: number;
  /** Pixel budget for the rendered page image. Defaults to 16_000_000. */
  maxPixels?: number;
  /** Base render scale before caps apply. Defaults to 2. */
  scale?: number;
}

export async function addRasterPage(output: PDFDocument, source: LocalPdf, pageNumber: number,
  signal: AbortSignal, regions: readonly RedactionRegion[] = [], options: RasterPageOptions = {}) {
  const { maxSide = 4000, quality = 0.92, maxPixels = 16_000_000, scale = 2 } = options;
  const size = await source.pageSize(pageNumber);
  const rendered = await source.renderPage(pageNumber, {
    scale,
    maxSide,
    maxPixels,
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
    const image = await encodeCanvas(canvas, regions.length ? 'image/png' : 'image/jpeg', quality);
    const bytes = await image.arrayBuffer();
    const embedded = regions.length ? await output.embedPng(bytes) : await output.embedJpg(bytes);
    signal.throwIfAborted();
    output.addPage([size.width, size.height]).drawImage(embedded, { x: 0, y: 0, ...size });
  } finally {
    rendered.release();
  }
}
