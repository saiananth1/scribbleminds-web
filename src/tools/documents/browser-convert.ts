import { ToolError, type ToolJob } from '../types';
import { decodeText, DocumentError, pdfFilename } from './text-pdf';

export type TextConverter = (text: string, signal: AbortSignal) => Promise<Uint8Array<ArrayBufferLike>>;

export async function convertDocument(job: ToolJob, converter: TextConverter, maxBytes?: number) {
  const [file] = job.files.document;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    job.signal.throwIfAborted();
    const output = await converter(decodeText(bytes, maxBytes), job.signal);
    return [{ blob: new Blob([new Uint8Array(output)], { type: 'application/pdf' }), filename: pdfFilename(file.name) }];
  } catch (error) {
    if (error instanceof DocumentError) throw new ToolError(job.messages[error.key]);
    throw error;
  }
}
