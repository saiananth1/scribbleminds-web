import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Split PDF by Page, Interval, or Custom Range',
      description: 'Split an unlocked PDF locally by page, interval, visual break, or custom range. Use files up to 20 MB and 100 pages, and download PDF parts or a ZIP.',
    },
    marketing: {
      subtitle: 'Separate a packet into chapters, pull out several groups of pages, or save one file per page. Preview the groups before you split.',
      howToHeading: 'Split and save the parts',
      howToSteps: [
        'Choose one unlocked PDF with Choose PDF up to 20 MB and 100 pages.',
        'Set Split by, entering pages per file, page ranges, or visual breaks as needed.',
        'Review Outputs to confirm file count, page numbers, and group boundaries.',
        'Select Split PDF, then download parts individually or as a zip and check edge pages.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Preview each part before exporting',
          body: 'Read the Outputs line for the file count and page grouping. Count from the first page of the PDF, including the cover sheet.',
        },
        {
          icon: 'scissors',
          title: 'Ranges that stay in ascending order',
          body: 'Separate groups with semicolons and pages with commas, such as 1–3; 6; 8–10. Use numbers from 1 to the last page in ascending order.',
        },
        {
          icon: 'eye',
          title: 'Visual breaks for short documents',
          body: 'On PDFs with 2–30 pages, select Break after page below a thumbnail to start a new part there without typing ranges.',
        },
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
          question: 'Does splitting a PDF upload the document?',
          answer: 'Splitting and downloading happen in your browser. Nothing is uploaded.',
        },
      ],
      relatedSlugs: ['extract-pdf-pages', 'merge-pdf', 'organize-pdf'],
    },
  },
};

export default editorial;
