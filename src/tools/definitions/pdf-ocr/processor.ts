import {
  beginText, endText, popGraphicsState, pushGraphicsState, setFontAndSize,
  setTextMatrix, setTextRenderingMode, showText, StandardFonts, TextRenderingMode, type PDFFont, type PDFPage,
} from 'pdf-lib';
import Tesseract from 'tesseract.js';
import workerUrl from 'tesseract.js/dist/worker.min.js?url';
import coreUrl from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';
import { encodeCanvas } from '../../pdf/canvas';
import { loadEditablePdf, savePdf } from '../../pdf/edit-pdf';
import { openLocalPdf, type RenderedPdfPage } from '../../pdf/local-pdf';
import { pdfStem } from '../../pdf/pdf-files';
import { ToolError, type ToolProcessor } from '../../types';
import { ocrPageLimit } from './definition';

function addSearchText(page: PDFPage, font: PDFFont, lines: readonly Tesseract.Line[], viewport: RenderedPdfPage['viewport']) {
  const fontKey = page.node.newFontDictionary(font.name, font.ref);
  const supported = new Set(font.getCharacterSet());
  const ops = [pushGraphicsState(), beginText(), setTextRenderingMode(TextRenderingMode.Invisible)];
  let count = 0;
  for (const { text, bbox } of lines) {
    const value = Array.from(text.normalize('NFC').trim()).filter((char) => supported.has(char.codePointAt(0)!)).join('');
    if (!value || bbox.x1 <= bbox.x0 || bbox.y1 <= bbox.y0) continue;
    const [x, y] = viewport.convertToPdfPoint(bbox.x0, bbox.y1);
    const [rightX, rightY] = viewport.convertToPdfPoint(bbox.x1, bbox.y1);
    const [topX, topY] = viewport.convertToPdfPoint(bbox.x0, bbox.y0);
    const size = Math.hypot(topX - x, topY - y);
    const naturalWidth = font.widthOfTextAtSize(value, size);
    if (!size || !naturalWidth || !Number.isFinite(size + naturalWidth)) continue;
    ops.push(setFontAndSize(fontKey, size), setTextMatrix(
      (rightX - x) / naturalWidth, (rightY - y) / naturalWidth,
      (topX - x) / size, (topY - y) / size, x, y,
    ), showText(font.encodeText(value)));
    count += 1;
  }
  if (count) page.pushOperators(...ops, endText(), popGraphicsState());
  return count;
}

export const process: ToolProcessor = async ({ files, signal, onWarning }) => {
  const [file] = files.pdf;
  const stop = AbortSignal.any([signal, AbortSignal.timeout(120_000)]);
  const pdf = await loadEditablePdf(file, stop);
  const source = await openLocalPdf(file, { signal: stop, maxPages: ocrPageLimit });
  let worker: Tesseract.Worker | undefined;
  let cancel!: () => void;
  let workerFailure!: (error: unknown) => void;
  let failed = false;
  const interrupted = new Promise<never>((_, reject) => {
    workerFailure = (error) => { failed = true; reject(error); };
    cancel = () => workerFailure(stop.reason);
    stop.addEventListener('abort', cancel, { once: true });
  });
  // A worker can fail while PDF.js is rendering a page, before the next race starts.
  void interrupted.catch(() => {});

  try {
    stop.throwIfAborted();
    const scanned: number[] = [];
    for (let page = 1; page <= source.pageCount; page += 1) {
      if (!await source.hasPageText(page)) scanned.push(page);
    }
    if (!scanned.length) throw new ToolError('The pages already contain selectable text.');
    const langPath = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}pdf-assets/ocr`;
    const startup = Tesseract.createWorker('eng', Tesseract.OEM.LSTM_ONLY, {
      workerPath: workerUrl, corePath: coreUrl, langPath,
      workerBlobURL: false, cacheMethod: 'none', errorHandler: workerFailure,
    }).then(async (created) => {
      if (failed) await created.terminate();
      return created;
    });
    worker = await Promise.race([startup, interrupted]);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const empty: number[] = [];
    for (const number of scanned) {
      const rendered = await source.renderPage(number, { scale: 3, maxSide: 2_800, maxPixels: 4_000_000, signal: stop });
      try {
        const image = await encodeCanvas(rendered.canvas, 'image/png');
        const result = await Promise.race([worker.recognize(image, {}, { blocks: true, text: false }), interrupted]);
        const lines = result.data.blocks?.flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines)) ?? [];
        if (!addSearchText(pdf.getPage(number - 1), font, lines, rendered.viewport)) empty.push(number);
      } finally {
        rendered.release();
      }
    }
    if (empty.length === scanned.length) throw new ToolError('No English text was recognized on the scanned pages. Try a clearer scan.');
    if (empty.length) onWarning?.(`No text was recognized on ${empty.length === 1 ? 'page' : 'pages'} ${empty.join(', ')}.`);
    return [await savePdf(pdf, `${pdfStem(file.name)}-searchable.pdf`, stop)];
  } catch (cause) {
    if (signal.aborted || cause instanceof ToolError) throw cause;
    if (stop.aborted) throw new ToolError('Recognition took too long. Try a PDF with fewer pages.');
    throw new ToolError('Text recognition failed. Try a clearer scan or a different PDF.');
  } finally {
    stop.removeEventListener('abort', cancel);
    await Promise.allSettled([source.close(), worker?.terminate()]);
  }
};
