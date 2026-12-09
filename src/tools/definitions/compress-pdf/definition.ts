import { advancedPdfTool } from '../../pdf/advanced-definition';

export default advancedPdfTool('compress-pdf', 100, [], {
  title: 'Compress PDF',
  description: 'Reduce PDF file size in your browser by optimizing its internal structure. Best for portal upload limits.',
  searchTerms: ['compress pdf', 'reduce pdf size', 'shrink pdf', 'optimize pdf'],
  action: 'Compress PDF',
  limitations: ['Optimization rewrites the file structure. Scanned-image PDFs may shrink only slightly.', 'Exporting rewrites the file and can invalidate existing certificate signatures.'],
  instructions: ['Choose a PDF up to 10 MB.', 'Compress PDF and download the optimized copy.'],
});
