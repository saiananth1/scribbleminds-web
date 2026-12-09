import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

export default pdfWorkspace('delete', {
  title: 'Delete PDF Pages',
  description: 'Remove unwanted pages from a PDF and download the pages you kept.',
  searchTerms: ['remove pdf pages', 'delete a page from pdf'],
  limitations: [singlePdfLimits, unlockedNote, copiesNote, 'The output PDF can be up to 80 MB.'],
  instructions: ['Choose a PDF.', 'Select the pages to delete. Leave at least one page unselected.', 'Select Delete selected pages and download the PDF.'],
});
