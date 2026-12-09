import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

export default pdfWorkspace('rotate', {
  title: 'Rotate PDF Pages',
  description: 'Turn individual PDF pages or a group of pages in 90-degree steps.',
  searchTerms: ['rotate pdf', 'turn pdf upside down', 'change pdf page orientation'],
  limitations: [singlePdfLimits, unlockedNote, copiesNote, 'The output PDF can be up to 80 MB.'],
  instructions: ['Choose a PDF.', 'Select the pages to turn and rotate them left or right. Check the preview.', 'Save the rotations and download the PDF.'],
});
