import { extractPageText } from './page-text';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PageViewport } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { ToolError } from '../types';
import { checkPageCount, readPdfBytes } from './pdf-files';
import type { ImagePlacement } from './image-placements';
import { normalizeRotation } from './page-state';

// PDF/A runs in a cross-origin isolated document for LibreOffice. WebKit
// requires its worker entry point to share that policy. A local module URL
// inherits it while the bundled PDF.js module stays on the site's origin.
let isolatedWorker: Promise<string> | undefined;
async function isolatedWorkerSource() {
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
  const rawWorkerUrl = `${base}pdf-assets/worker/pdf.worker.min.mjs`;
  const response = await fetch(rawWorkerUrl, { mode: 'same-origin' });
  if (!response.ok) throw new Error('PDF preview worker could not load.');
  const script = new Blob([await response.arrayBuffer()], { type: 'text/javascript' });
  return URL.createObjectURL(script);
}

interface RenderOptions {
  scale: number;
  maxSide: number;
  maxPixels: number;
  intent?: 'display' | 'print';
  rotationDelta?: number;
  signal?: AbortSignal;
}

export interface RenderedPdfPage {
  canvas: HTMLCanvasElement;
  viewport: PageViewport;
  release(): void;
}

export interface LocalPdf {
  readonly pageCount: number;
  /** Visible dimensions after rotation. Use page units for drawing in pdf-lib. */
  pageSize(pageNumber: number, pageUnits?: boolean): Promise<{ width: number; height: number }>;
  imagePlacements(): Promise<Map<string, ImagePlacement>>;
  hasPageText(pageNumber: number): Promise<boolean>;
  pageText(pageNumber: number): Promise<string>;
  /** Page numbers are one-based. The caller owns the returned canvas and must release it. */
  renderPage(pageNumber: number, options: RenderOptions): Promise<RenderedPdfPage>;
  /** Cancel outstanding document work and release its worker. Safe to call more than once. */
  close(): Promise<void>;
}

/** Open local bytes with a dedicated PDF.js worker. Abort the signal or close the session when done. */
export async function openLocalPdf(file: Blob, options: { signal?: AbortSignal; maxPages?: number } = {}): Promise<LocalPdf> {
  const { signal, maxPages } = options;
  const bytes = await readPdfBytes(file, signal);
  if (globalThis.crossOriginIsolated) {
    isolatedWorker ??= isolatedWorkerSource().catch(error => {
      isolatedWorker = undefined;
      throw error;
    });
    GlobalWorkerOptions.workerSrc = await isolatedWorker;
    signal?.throwIfAborted();
  } else {
    GlobalWorkerOptions.workerSrc = workerUrl;
  }
  const assets = new URL(`${import.meta.env.BASE_URL.replace(/\/?$/, '/')}pdf-assets/`, window.location.origin);
  const task = getDocument({
    data: bytes,
    cMapUrl: new URL('cmaps/', assets).href,
    iccUrl: new URL('iccs/', assets).href,
    standardFontDataUrl: new URL('standard_fonts/', assets).href,
    wasmUrl: new URL('wasm/', assets).href,
    disableWorkerRendering: true,
    stopAtErrors: true,
    maxImageSize: 24_000_000,
    canvasMaxAreaInBytes: 24_000_000 * 4,
  });

  let closing: Promise<void> | undefined;
  const close = () => {
    signal?.removeEventListener('abort', abort);
    return closing ??= task.destroy();
  };
  const abort = () => { void close().catch(() => {}); };
  signal?.addEventListener('abort', abort, { once: true });

  try {
    const pdf = await task.promise;
    signal?.throwIfAborted();
    checkPageCount(pdf.numPages, maxPages);
    return {
      pageCount: pdf.numPages,
      close,
      async imagePlacements() {
        const { imagePlacements } = await import('./image-placements');
        return imagePlacements(pdf, signal);
      },
      async hasPageText(number) {
        signal?.throwIfAborted();
        const page = await pdf.getPage(number);
        try {
          const content = await page.getTextContent();
          signal?.throwIfAborted();
          return content.items.some((item) => 'str' in item && item.str.trim().length > 0);
        } finally {
          page.cleanup();
        }
      },
      async pageText(number) {
        signal?.throwIfAborted();
        const page = await pdf.getPage(number);
        try {
          const content = await page.getTextContent();
          signal?.throwIfAborted();
          return extractPageText(content.items);
        } finally {
          page.cleanup();
        }
      },
      async pageSize(number, pageUnits) {
        signal?.throwIfAborted();
        const page = await pdf.getPage(number);
        try {
          const viewport = page.getViewport({ scale: 1 });
          const unit = pageUnits ? viewport.userUnit : 1;
          return { width: viewport.width / unit, height: viewport.height / unit };
        } finally {
          page.cleanup();
        }
      },
      async renderPage(number, render) {
        signal?.throwIfAborted();
        render.signal?.throwIfAborted();
        const page = await pdf.getPage(number);
        const canvas = document.createElement('canvas');
        const release = () => {
          canvas.width = canvas.height = 0;
          canvas.remove();
        };
        try {
          render.signal?.throwIfAborted();
          const rotation = normalizeRotation(page.rotate + (render.rotationDelta ?? 0));
          const unit = page.getViewport({ scale: 1, rotation });
          if (!Number.isFinite(unit.width * unit.height) || unit.width <= 0 || unit.height <= 0) {
            throw new ToolError('This page has invalid dimensions. Try saving a fresh copy of the PDF.');
          }
          const scale = Math.min(render.scale, render.maxSide / Math.max(unit.width, unit.height),
            Math.sqrt(render.maxPixels / (unit.width * unit.height)));
          const viewport = page.getViewport({ scale, rotation });
          canvas.width = Math.max(1, Math.floor(viewport.width));
          canvas.height = Math.max(1, Math.floor(viewport.height));
          const pending = page.render({ canvas, viewport, intent: render.intent, background: '#fff' });
          const cancel = () => pending.cancel();
          render.signal?.addEventListener('abort', cancel, { once: true });
          try {
            await pending.promise;
            signal?.throwIfAborted();
            render.signal?.throwIfAborted();
          } finally {
            render.signal?.removeEventListener('abort', cancel);
          }
          return { canvas, viewport, release };
        } catch (error) {
          release();
          if (signal?.aborted || render.signal?.aborted || error instanceof ToolError) throw error;
          throw new ToolError('A page could not be rendered. Try a simpler PDF with images under 24 megapixels.');
        } finally {
          page.cleanup();
        }
      },
    };
  } catch (error) {
    await close().catch(() => {});
    signal?.throwIfAborted();
    if (error instanceof ToolError) throw error;
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new ToolError('This PDF is encrypted. Choose an unlocked copy and try again.');
    }
    throw new ToolError('This PDF could not be opened. Try saving a fresh copy in your PDF reader.');
  }
}
