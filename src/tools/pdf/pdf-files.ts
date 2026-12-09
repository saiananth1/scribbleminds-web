import { ToolError, type ToolResult } from '../types';
import { pdfLimits } from './limits';

export async function readPdfBytes(file: Blob, signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (file.size > pdfLimits.fileBytes) throw new ToolError('Choose a PDF no larger than 20 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  signal?.throwIfAborted();
  if (!/%PDF-\d\.\d/.test(new TextDecoder('ascii').decode(bytes.subarray(0, 1024)))) {
    throw new ToolError('This file is not a readable PDF. Choose a valid PDF and try again.');
  }
  return bytes;
}

export function pdfStem(filename: string) {
  return filename.replace(/\.[^.]+$/, '').trim() || 'document';
}

export function addResult(results: ToolResult[], result: ToolResult) {
  const bytes = results.reduce((total, item) => total + item.blob.size, result.blob.size);
  if (bytes > pdfLimits.outputBytes) {
    throw new ToolError('The output exceeds 80 MB. Try fewer pages or smaller files.');
  }
  results.push(result);
}

export function checkPageCount(count: number, maximum: number = pdfLimits.pages) {
  if (!count) throw new ToolError('This PDF has no pages. Choose another file.');
  if (count > maximum) throw new ToolError(`Use a PDF or selection with no more than ${maximum} pages.`);
}
