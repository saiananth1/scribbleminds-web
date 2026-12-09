import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

export default pdfWorkspace('extract', {
  title: 'Extract PDF Pages',
  description: 'Save selected pages of a PDF as a separate document.',
  searchTerms: ['copy pdf pages', 'save specific pages'],
  limitations: [singlePdfLimits, unlockedNote, copiesNote, 'The output PDF can be up to 80 MB.'],
  instructions: ['Choose a PDF.', 'Select the pages you want to keep.', 'Select Extract selected pages and download the PDF.'],
});
