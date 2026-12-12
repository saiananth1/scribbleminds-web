import { defineTool } from '../../types';
import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfForm, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfForm('split-pdf', {
  title: 'Split PDF',
  description: 'Separate every page, split at regular intervals or visual breaks, or save custom page ranges as separate PDFs.',
  action: 'Split PDF',
  searchTerms: ['separate pdf pages', 'divide pdf', 'split pdf into files'],
  limitations: [singlePdfLimits, unlockedNote, 'Create up to 30 output PDFs and 80 MB of downloads per run.', copiesNote],
  instructions: [
    'Choose the document to split.',
    'Select Every page, Every N pages, or Custom ranges and describe each output file.',
    'Split the PDF and download the files you need.',
  ],
  fields: {
    mode: {
      label: 'Split by',
      choices: {
        pages: 'Every page',
        'every-n': 'Every N pages',
        ranges: 'Custom ranges',
      },
    },
    per: { label: 'Pages per file', hint: 'Break the PDF after every N pages. For example, 2 turns a 4-page PDF into two files.' },
    ranges: { label: 'Page ranges', hint: 'For custom ranges, enter 1–3; 6; 8–10. Each group becomes a separate PDF. Commas combine pages within a group.' },
  },
}, [
  { id: 'mode', kind: 'select', initial: 'pages', values: ['pages', 'every-n', 'ranges'] },
  { id: 'per', kind: 'number', initial: 2, min: 1, step: 1 },
  { id: 'ranges', kind: 'text', maxLength: 600 },
]);

export default defineTool({
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      seo: {
        title: 'Split PDF by Page, Interval, or Custom Range',
        description: 'Split an unlocked PDF locally by page, interval, visual break, or custom range. Use files up to 20 MB and 100 pages, and download PDF parts or a ZIP.',
        heading: 'Split PDF',
      },
      marketing: {
        subtitle: 'Separate a packet into chapters, pull out several groups of pages, or save one file per page. Preview the groups before you split.',
        trustBullets: [
          'Open one unlocked PDF up to 20 MB and 100 pages',
          'Export up to 30 PDFs totaling 80 MB',
          'Split and download on your device',
        ],
        comparison: {
          title: 'Choose how to break up the PDF',
          columns: ['Mode', 'What to enter', 'What you get'],
          rows: [
            ['Every page', 'Choose the mode.', 'One PDF for each page, up to 30 files.'],
            ['Every N pages', 'Enter a number in Pages per file.', 'Groups of that size, with a shorter last file if pages are left over.'],
            ['Custom ranges', 'Enter one group per output. Separate groups with semicolons.', 'One PDF for each group, including groups of nonadjacent pages.'],
            ['Visual breaks', 'Select Break after page below the thumbnail on a 2–30 page PDF.', 'A new part starts after each marked page.'],
          ],
        },
        example: {
          title: 'Split a 12-page packet into three files',
          input: 'q3-board-packet.pdf · 12 pages\nCustom ranges: 1, 3–6; 7–10; 12',
          output: 'q3-board-packet-part-1.pdf · Pages 1 and 3–6\nq3-board-packet-part-2.pdf · Pages 7–10\nq3-board-packet-part-3.pdf · Page 12',
          note: 'A comma keeps pages in the same file. A semicolon starts a new file. Use Download all (.zip) to save all three together.',
        },
        features: [
          {
            icon: 'layers',
            title: 'Preview each part before exporting',
            body: 'Check the Outputs line for the file count and which pages go into each file. Count pages from the beginning of the PDF, including the cover sheet, even if the printed page numbers begin later.',
          },
        ],
        howToHeading: 'Split and save the parts',
        howToSteps: [
          'Choose an unlocked PDF.',
          'Choose a mode. Enter a group size, type ranges, or set breaks on the page previews as needed.',
          'Check the Outputs preview, select Split PDF, then download the parts separately or as a ZIP.',
        ],
        faqsHeading: 'Split PDF',
        faqs: [
          {
            question: 'Why does Every page hit the file limit?',
            answer: 'It creates one file per input page. For a PDF with more than 30 pages, choose Every N pages for larger groups or use Custom ranges in batches of up to 30 output groups.',
          },
          {
            question: 'Why is a custom range marked invalid?',
            answer: 'Use numbers from 1 to the last page. Write ranges in ascending order, such as 3–6. Use a comma between pages in a group and a semicolon between groups.',
          },
          {
            question: 'Why are visual break buttons missing?',
            answer: 'Break after page is available for PDFs with 2–30 pages. For a longer PDF, enter the groups directly with Custom ranges.',
          },
          {
            question: 'How can I save several selected pages into one new PDF?',
            answer: 'Enter those pages in one Custom ranges group using commas. Extract PDF Pages also lets you select pages visually.',
          },
          {
            question: 'Can I split a password-protected PDF?',
            answer: 'Open the file with Unlock PDF and enter its password. Choose the unlocked copy for splitting.',
          },
          {
            question: 'What happens when I share a split part privately?',
            answer: 'Splitting and downloading happen in your browser. Creating a private link uploads only the output you choose, up to 10 MB, for the verified recipient you specify.',
          },
        ],
      },
    },
  },
});
