import { ToolError } from '../types';
import { pdfLimits } from './limits';
import type { LocalPdf } from './local-pdf';
import { encodeCanvas } from './canvas';

export async function printPdf(pdf: LocalPdf, signal: AbortSignal, progress: (text: string) => void) {
  if (pdf.pageCount > pdfLimits.printPages) {
    throw new ToolError('Browser printing supports up to 30 pages. Download the original or split it into smaller PDFs to print.');
  }
  const host = document.createElement('div');
  host.dataset.pdfPrintRoot = '';
  host.setAttribute('aria-hidden', 'true');
  const urls: string[] = [];
  const release = () => {
    window.removeEventListener('afterprint', release);
    window.removeEventListener('pagehide', release);
    signal.removeEventListener('abort', release);
    host.remove();
    for (const url of urls.splice(0)) URL.revokeObjectURL(url);
  };

  signal.addEventListener('abort', release, { once: true });
  window.addEventListener('pagehide', release, { once: true });
  const maxPixels = Math.min(1_500_000, Math.floor(24_000_000 / pdf.pageCount));
  try {
    for (let number = 1; number <= pdf.pageCount; number += 1) {
      progress(`Preparing page ${number} of ${pdf.pageCount} for printing…`);
      const rendered = await pdf.renderPage(number, { scale: 2, maxSide: 1800, maxPixels, intent: 'print', signal });
      try {
        const blob = await encodeCanvas(rendered.canvas, 'image/jpeg', 0.92);
        signal.throwIfAborted();
        const url = URL.createObjectURL(blob);
        urls.push(url);
        const image = new Image();
        image.alt = '';
        image.src = url;
        await image.decode();
        host.append(image);
      } finally {
        rendered.release();
      }
    }
    signal.throwIfAborted();
    document.body.append(host);
    window.addEventListener('afterprint', release, { once: true });
    window.print();
  } catch (error) {
    release();
    throw error;
  }
  return release;
}
