import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

export default pdfWorkspace('organize', {
  title: 'Reorder PDF Pages',
  description: 'Move PDF pages into the right sequence and save the new order.',
  searchTerms: ['organize pdf', 'rearrange pdf pages', 'move pages'],
  limitations: [singlePdfLimits, unlockedNote, copiesNote, 'The output PDF can be up to 80 MB.'],
  instructions: ['Choose a PDF.', 'Drag pages into position or use the Move up and Move down buttons.', 'Save the new page order and download the PDF.'],
});
