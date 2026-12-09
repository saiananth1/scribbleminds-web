import { ToolError, type ToolJob } from '../../types';
import { DocumentError, pdfFilename } from '../../documents/text-pdf';
import { htmlPdf } from '../../documents/html-pdf';
import type { ToolProcessor } from '../../types';

async function convertHtml(job: ToolJob) {
  const [file] = job.files.document;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    job.signal.throwIfAborted();
    const output = await htmlPdf(bytes, job.signal);
    return [{ blob: new Blob([new Uint8Array(output)], { type: 'application/pdf' }), filename: pdfFilename(file.name) }];
  } catch (error) {
    if (error instanceof DocumentError) throw new ToolError(job.messages[error.key]);
    throw error;
  }
}

export const process: ToolProcessor = (job) => convertHtml(job);
