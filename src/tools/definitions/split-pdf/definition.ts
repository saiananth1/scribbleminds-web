import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfForm, unlockedNote } from '../../pdf/tool-definitions';

export default pdfForm('split-pdf', {
  title: 'Split PDF',
  description: 'Separate a PDF into individual pages or save multiple page ranges as separate PDFs.',
  action: 'Split PDF',
  searchTerms: ['separate pdf pages', 'divide pdf', 'split pdf into files'],
  limitations: [singlePdfLimits, unlockedNote, 'Create up to 30 output PDFs and 80 MB of downloads per run.', copiesNote],
  instructions: [
    'Choose the document to split.',
    'Select Every page, or select Custom ranges and enter each output separated by a semicolon.',
    'Split the PDF and download the files you need.',
  ],
  fields: {
    mode: { label: 'Split by', choices: { pages: 'Every page', ranges: 'Custom ranges' } },
    ranges: { label: 'Page ranges', hint: 'For custom ranges, enter 1–3; 6; 8–10. Each group becomes a separate PDF. Commas combine pages within a group.' },
  },
}, [
  { id: 'mode', kind: 'select', initial: 'pages', values: ['pages', 'ranges'] },
  { id: 'ranges', kind: 'text', maxLength: 600 },
]);
