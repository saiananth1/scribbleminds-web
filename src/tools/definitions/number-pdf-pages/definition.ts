import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfForm, unlockedNote } from '../../pdf/tool-definitions';

export default pdfForm('number-pdf-pages', {
  title: 'Number PDF Pages',
  description: 'Add consecutive page numbers at the bottom center of every page.',
  action: 'Add page numbers',
  searchTerms: ['add page numbers pdf', 'paginate pdf'],
  limitations: [singlePdfLimits, unlockedNote, 'Numbers sit over the original page content. The output can be up to 80 MB.', copiesNote],
  instructions: ['Choose a PDF.', 'Enter the number to show on the first page.', 'Add page numbers and download the PDF.'],
  fields: { start: { label: 'First page number' } },
}, [{ id: 'start', kind: 'number', initial: 1, min: 1, max: 999999, required: true, step: 1 }]);
