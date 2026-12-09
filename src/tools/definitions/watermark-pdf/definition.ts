import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfForm, unlockedNote } from '../../pdf/tool-definitions';

export default pdfForm('watermark-pdf', {
  title: 'Watermark PDF',
  description: 'Add a diagonal, translucent text watermark across every page of a PDF.',
  action: 'Add watermark',
  searchTerms: ['watermark pdf', 'add draft stamp to pdf', 'stamp PDF'],
  limitations: [singlePdfLimits, unlockedNote, 'Use one line of Latin text and common punctuation, up to 80 characters. The output can be up to 80 MB.', copiesNote],
  instructions: ['Choose a PDF.', 'Enter the text to appear across each page.', 'Add the watermark and download the PDF.'],
  fields: { text: { label: 'Watermark text', hint: 'For example, DRAFT or CONFIDENTIAL.' } },
}, [{ id: 'text', kind: 'text', maxLength: 80, required: true }]);
