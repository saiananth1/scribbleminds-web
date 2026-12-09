import { defineTool, type BrowserToolCopy, type ToolField } from '../types';

export const advancedPdfBytes = 10 * 1024 * 1024;
export const onDevice = 'This tool processes files on your device.';

export function advancedPdfTool(
  slug: string,
  pages: number,
  settings: readonly ToolField[],
  copy: Omit<BrowserToolCopy, 'download' | 'success' | 'processingNote' | 'files'>,
) {
  return defineTool({
    category: 'pdf',
    slug,
    workflow: 'browser',
    maxTotalBytes: advancedPdfBytes,
    inputs: [{ id: 'pdf', accept: ['.pdf', 'application/pdf'], minFiles: 1, maxFiles: 1, maxFileBytes: advancedPdfBytes }],
    fields: settings,
    copy: { en: {
      ...copy,
      download: 'Download PDF',
      success: 'Your PDF is ready.',
      processingNote: onDevice,
      files: { pdf: { label: 'PDF file', choose: 'Choose PDF', formats: `One PDF up to 10 MB and ${pages} pages.` } },
    } },
  });
}
