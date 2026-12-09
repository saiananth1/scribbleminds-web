import { singlePdfLimits } from '../../pdf/limits';
import { pdfForm, unlockedNote } from '../../pdf/tool-definitions';

export default pdfForm('extract-pdf-images', {
  title: 'Extract Images from PDF',
  description: 'Download supported embedded JPEG images directly from a PDF without re-encoding them.',
  searchTerms: ['extract pdf images', 'download photos from pdf', 'pull jpg from pdf'],
  action: 'Extract JPEGs',
  limitations: [
    singlePdfLimits, unlockedNote,
    'Supports 8-bit grayscale or RGB JPEG resources on pages and nested forms. Inline images, transparency masks, transformed colors, and other encodings are skipped.',
    'Each distinct image resource is exported once. Up to 30 JPEGs and 80 MB can be exported per run.',
  ],
  instructions: ['Choose the PDF that contains the images.', 'Select Extract JPEGs.', 'Download the extracted images. Use PDF to JPG or PDF to PNG for whole-page exports.'],
}, [], 'JPG');
