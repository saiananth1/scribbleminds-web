import { mergeLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

export default pdfWorkspace('merge', {
  title: 'Merge PDFs',
  description: 'Combine several PDF files into one document in the order you choose.',
  searchTerms: ['combine pdf', 'join pdf files', 'concatenate documents'],
  limitations: [mergeLimits, unlockedNote, copiesNote, 'The merged PDF can be up to 80 MB.'],
  instructions: ['Choose the PDFs to combine.', 'Move the files into the order you want.', 'Merge the files and download the PDF.'],
});
