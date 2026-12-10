import { ToolError, type ToolJob, type ToolResult } from '../types';
import { encodeCanvas } from './canvas';
import { pdfLimits } from './limits';
import { openLocalPdf } from './local-pdf';
import { pageNumbers } from './page-ranges';
import { addResult, pdfStem } from './pdf-files';

export async function exportPages({ files, fields, signal, onDispose }: ToolJob, format: 'jpg' | 'png') {
  const file = files.pdf[0];
  const pdf = await openLocalPdf(file, { signal });
  onDispose(() => { void pdf.close().catch(() => {}); });
  try {
    const raw = String(fields.pages ?? '').trim();
    const numbers = raw
      ? pageNumbers(raw, pdf.pageCount)
      : Array.from({ length: pdf.pageCount }, (_, index) => index + 1);
    if (numbers.length > pdfLimits.exports) {
      throw new ToolError('Export up to 30 pages at a time. Enter a smaller page range.');
    }
    const type = format === 'jpg' ? 'image/jpeg' : 'image/png';
    const results: ToolResult[] = [];
    for (const number of numbers) {
      const rendered = await pdf.renderPage(number, { scale: 2, maxSide: 4000, maxPixels: 16_000_000, signal });
      try {
        const blob = await encodeCanvas(rendered.canvas, type, format === 'jpg' ? 0.92 : undefined);
        signal.throwIfAborted();
        addResult(results, { blob, filename: `${pdfStem(file.name)}-page-${number}.${format}` });
      } finally {
        rendered.release();
      }
    }
    return results;
  } finally {
    await pdf.close().catch(() => {});
  }
}
