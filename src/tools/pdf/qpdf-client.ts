import { ToolError, type ToolProcessor } from '../types';
import { pdfStem, readPdfBytes } from './pdf-files';
import type { QpdfReply, QpdfRequest } from './qpdf-worker';

export const passwordPdf = (operation: 'protect' | 'unlock'): ToolProcessor => async (job) => {
  const file = job.files.pdf[0];
  const password = job.fields.password;
  if (typeof password !== 'string' || !password || password.includes('\0')
    || new TextEncoder().encode(password).byteLength > 127) {
    throw new ToolError('Enter a password of 1 to 127 UTF-8 bytes.');
  }
  const confirm = job.fields['confirm-password'];
  if (typeof confirm === 'string' && confirm !== password) {
    throw new ToolError('Passwords do not match. Re-enter the same password in both fields.');
  }
  const bytes = (await readPdfBytes(file, job.signal)).buffer as ArrayBuffer;
  const output = await runQpdf({ operation, bytes, password }, job);
  return [{
    blob: new Blob([output], { type: 'application/pdf' }),
    filename: `${pdfStem(file.name)}-${operation === 'protect' ? 'protected' : 'unlocked'}.pdf`,
  }];
};

export const compressPdf: ToolProcessor = async (job) => {
  const file = job.files.pdf[0];
  const bytes = (await readPdfBytes(file, job.signal)).buffer as ArrayBuffer;
  const output = await runQpdf({ operation: 'compress', bytes }, job);
  return [{
    blob: new Blob([output], { type: 'application/pdf' }),
    filename: `${pdfStem(file.name)}-compressed.pdf`,
  }];
};

export function runQpdf(request: QpdfRequest, job: Parameters<ToolProcessor>[0]) {
  job.signal.throwIfAborted();
  const worker = new Worker(new URL('./qpdf-worker.ts', import.meta.url), { type: 'module' });
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new ToolError('Processing took too long. Try a smaller PDF.')), 60_000);
    const cancel = () => reject(job.signal.reason);
    job.signal.addEventListener('abort', cancel, { once: true });
    job.onDispose(() => {
      window.clearTimeout(timer);
      job.signal.removeEventListener('abort', cancel);
      worker.terminate();
    });
    worker.onmessage = ({ data }: MessageEvent<QpdfReply>) => {
      if ('error' in data) reject(new ToolError(data.error));
      else resolve(data.bytes);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      reject(new ToolError('The PDF engine could not start. Retry or use a current browser.'));
    };
    worker.postMessage(request, [request.bytes]);
  });
}
