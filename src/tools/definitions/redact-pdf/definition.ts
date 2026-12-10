import { defineTool } from '../../types';

export const redactionLimits = { bytes: 10 * 1024 * 1024, pages: 30, regions: 100 };

export default defineTool({
  slug: 'redact-pdf',
  category: 'pdf',
  workflow: 'custom',
  copy: { en: {
    title: 'Redact PDF',
    description: 'Mark private information on each page and export a PDF that contains only the visible, redacted page images.',
    searchTerms: ['redact pdf', 'black out pdf', 'remove sensitive information', 'hide private text'],
    processingNote: 'This tool processes files on your device.',
    limitations: [
      'Choose an unlocked PDF up to 10 MB and 30 pages.',
      'Every exported page is an image at up to 144 dpi. Original metadata, attachments, selectable text, links, and form controls are discarded.',
      'Review all pages in the downloaded copy before sharing it. Keep the original for editing.',
    ],
    instructions: ['Choose a PDF.', 'Draw boxes or enter coordinates for each area you want to redact.', 'Download the redacted copy and review every page.'],
  } },
});
