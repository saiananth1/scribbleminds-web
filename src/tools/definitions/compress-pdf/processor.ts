import { PDFDocument } from 'pdf-lib';
import { ToolError, type ToolProcessor, type ToolResult } from '../../types';
import { savePdf } from '../../pdf/edit-pdf';
import { addResult, checkPageCount, pdfStem } from '../../pdf/pdf-files';
import { COMPRESS_LEVELS, parseCompressLevel } from '../../pdf/compress-levels';
import { openLocalPdf } from '../../pdf/local-pdf';
import { compressPdf } from '../../pdf/qpdf-client';
import { addRasterPage } from '../../pdf/raster-pdf';

const rasterTimeoutMs = 60_000;

export const process: ToolProcessor = async (job) => {
  const level = parseCompressLevel(job.fields.level);
  if (level === 'basic') return compressPdf(job);

  // Moderate and Strong rebuild every page as a capped-resolution JPEG so the
  // output is genuinely smaller; text becomes pixels by design. Page sizes are
  // preserved, and input limits are unchanged (one unlocked PDF, 100 pages).
  const file = job.files.pdf[0];
  const settings = COMPRESS_LEVELS[level];
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort(job.signal.reason);
  job.signal.addEventListener('abort', cancel, { once: true });
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, rasterTimeoutMs);
  const signal = controller.signal;
  try {
    const local = await openLocalPdf(file, { signal, maxPages: 100 });
    try {
      checkPageCount(local.pageCount, 100);
      const output = await PDFDocument.create();
      for (let page = 1; page <= local.pageCount; page += 1) {
        signal.throwIfAborted();
        await addRasterPage(output, local, page, signal, [], {
          maxSide: settings.maxSide,
          quality: settings.quality,
          scale: 4,
        });
      }
      const saved = await savePdf(output, `${pdfStem(file.name)}-compressed.pdf`, signal);
      saved.note = `${settings.label} compression · ${local.pageCount} ${local.pageCount === 1 ? 'page' : 'pages'} · pages rebuilt as images, text not selectable`;
      const artifacts: ToolResult[] = [];
      addResult(artifacts, saved);
      return artifacts;
    } finally {
      await local.close().catch(() => {});
    }
  } catch (error) {
    if (timedOut) throw new ToolError('Processing took too long. Try a smaller PDF.');
    throw error;
  } finally {
    window.clearTimeout(timer);
    job.signal.removeEventListener('abort', cancel);
  }
};
