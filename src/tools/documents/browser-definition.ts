import { defineTool } from '../types';
import { pageLimit, textLimit } from './text-pdf';

const messages = {
  invalid: 'Choose a nonempty, valid UTF-8 document.',
  characters: 'The document contains characters outside the supported Western European font.',
  pages: `This document would exceed ${pageLimit} PDF pages. Split it into smaller files.`,
};

export function documentDefinition(slug: string, format: string, accept: string[], description: string,
  limitations: string[], processorMessages: Record<string, string> = {}) {
  const title = `Convert ${format} to PDF`;
  const maxBytes = format === 'CSV' ? Number.MAX_SAFE_INTEGER : textLimit;
  return defineTool({
    slug, category: 'pdf', workflow: 'browser',
    maxTotalBytes: maxBytes,
    inputs: [{ id: 'document', accept, minFiles: 1, maxFiles: 1, maxFileBytes: maxBytes }],
    copy: { en: {
      title, description, searchTerms: [`${format.toLowerCase()} to pdf`, 'convert document'],
      processingNote: 'This tool processes files on your device.',
      limitations: format === 'CSV' ? limitations : [
        `Choose a UTF-8 file up to 256 KiB. The PDF can contain up to ${pageLimit} pages.`,
        'The built-in font supports Western European text.', ...limitations],
      instructions: [`Choose or drop a ${format} file.`, `Select ${title}.`, 'Download the PDF.'],
      action: title, download: 'Download PDF', success: 'Your PDF is ready to download.',
      files: { document: { label: `${format} file`, choose: `Choose ${format}`, formats: accept.join(', ') } },
      processorMessages: { ...messages, ...processorMessages },
    } },
  });
}
