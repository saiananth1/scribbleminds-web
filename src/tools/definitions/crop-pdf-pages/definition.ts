import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

export default pdfWorkspace('crop', {
  title: 'Crop PDF Pages',
  description: 'Trim the visible borders of selected PDF pages with a live crop guide.',
  searchTerms: ['crop pdf', 'trim pdf margins', 'change pdf crop box'],
  limitations: [singlePdfLimits, unlockedNote, 'Cropping hides content outside the new visible area. Hidden content remains in the PDF.', 'Margins are measured as a percentage of each page’s visible width or height.', copiesNote, 'The output PDF can be up to 80 MB.'],
  instructions: ['Choose a PDF and select the pages to crop.', 'Enter the percentage to trim from each edge and inspect the crop guide.', 'Crop the selected pages and download the PDF.'],
});
