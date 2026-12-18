import { ToolError, type ToolProcessor } from '../../types';
import { pdfStem, readPdfBytes } from '../../pdf/pdf-files';
import { COMPRESS_LEVELS, parseCompressLevel, type CompressLevel } from '../../pdf/compress-levels';
import { runQpdf } from '../../pdf/qpdf-client';

// A File is immutable. Reuse the measured candidate for export, keeping at most
// one image variant and the lossless pass while this file is still selected.
interface Candidates {
  lossless: Blob;
  variant?: { level: CompressLevel; blob: Blob };
}
const candidates = new WeakMap<File, Candidates>();

function worthwhile(candidate: Blob, baseline: Blob) {
  return candidate.size > 0 && candidate.size <= baseline.size * 0.99;
}

async function clean(file: File, signal: AbortSignal) {
  const bytes = (await readPdfBytes(file, signal)).buffer as ArrayBuffer;
  const disposers: Array<() => void> = [];
  try {
    const output = await runQpdf({ operation: 'compress', bytes }, {
      signal, onDispose: (dispose) => disposers.push(dispose),
    });
    return new Blob([output], { type: 'application/pdf' });
  } finally {
    for (const dispose of disposers) dispose();
  }
}

export interface PreparedCompression {
  blob: Blob;
  /** True when Moderate or Strong could not improve on Basic's lossless output. */
  sameAsBasic: boolean;
}

export async function prepareCompression(file: File, level: CompressLevel, signal: AbortSignal): Promise<PreparedCompression> {
  signal.throwIfAborted();
  let cached = candidates.get(file);
  if (!cached) {
    // qpdf also validates the input, encryption and page count before any fallback.
    const cleaned = await clean(file, signal);
    signal.throwIfAborted();
    cached = { lossless: worthwhile(cleaned, file) ? cleaned : file };
    candidates.set(file, cached);
  }
  if (level === 'basic') return { blob: cached.lossless, sameAsBasic: false };
  if (cached.variant?.level === level) {
    return { blob: cached.variant.blob, sameAsBasic: cached.variant.blob === cached.lossless };
  }

  const { compressImages } = await import('../../pdf/compress-images');
  let best = cached.lossless;
  try {
    const output = await compressImages(best, COMPRESS_LEVELS[level], signal);
    if (output && worthwhile(output, best)) best = output;
  } catch {
    // If the second parser cannot safely rewrite the document, keep the
    // validated lossless version. Cancellation must never publish a result.
    signal.throwIfAborted();
  }
  signal.throwIfAborted();
  cached.variant = { level, blob: best };
  return { blob: best, sameAsBasic: best === cached.lossless };
}

export const process: ToolProcessor = async (job) => {
  const file = job.files.pdf[0];
  const controller = new AbortController();
  job.signal.throwIfAborted();
  const cancel = () => controller.abort(job.signal.reason);
  job.signal.addEventListener('abort', cancel, { once: true });
  const timer = window.setTimeout(() => controller.abort(new ToolError('Processing took too long. Try a smaller PDF.')), 60_000);
  try {
    const { blob } = await prepareCompression(file, parseCompressLevel(job.fields.level), controller.signal);
    const filename = blob === file ? file.name : `${pdfStem(file.name)}-compressed.pdf`;
    return [{ blob, filename }];
  } finally {
    window.clearTimeout(timer);
    job.signal.removeEventListener('abort', cancel);
  }
};
