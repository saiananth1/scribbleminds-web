import { singlePdfLimits } from '../../pdf/limits';
import { pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

export default pdfWorkspace('view', {
  title: 'PDF Viewer',
  description: 'Open a PDF in your browser, inspect each page at different zoom levels, and print the document.',
  searchTerms: ['open pdf', 'read pdf online', 'print pdf', 'pdf reader'],
  limitations: [
    singlePdfLimits, unlockedNote,
    'Print up to 30 pages as images at up to 144 dpi, fitted to your chosen paper. Download the original for full-resolution printing.',
    'The preview shows page images. It does not support text selection, interactive forms or links. Individual embedded images may have up to 24 megapixels.',
  ],
  instructions: ['Choose a PDF to open locally.', 'Use the page controls and zoom to inspect the document.', 'Select Print PDF to open your browser’s print dialog.'],
});
