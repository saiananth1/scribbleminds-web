import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Split PDF by Page, Interval, or Custom Range',
      description: 'Split an unlocked PDF up to 20 MB and 100 pages by every page, fixed N-page intervals, visual breaks, or custom semicolon ranges locally.',
      heading: 'Split PDF',
    },
    marketing: {
      subtitle: 'Separate a packet into chapters, pull out groups of pages, or save one file per page after previewing outputs.',
      howToHeading: 'Split and save the parts',
      howToSteps: [
        'Select Choose PDF to open an unlocked PDF up to 20 MB and 100 pages.',
        'Pick Every page, Every N pages, or Custom ranges under Split by, or click Break after page toggles.',
        'Check the Outputs preview, select Split PDF, and download individual parts or the ZIP bundle.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Live Outputs summary before exporting',
          body: 'Lists the file count and page groups for the first six outputs so you verify boundaries before splitting.',
        },
        {
          icon: 'grid',
          title: 'Visual Break after page toggles',
          body: 'PDFs from 2 to 30 pages show break buttons that switch Split by to Custom ranges automatically.',
        },
        {
          icon: 'layers',
          title: 'Commas group, semicolons separate',
          body: 'Combine nonadjacent pages with commas like 1, 3–6 and separate each output PDF with a semicolon.',
        },
      ],
      faqsHeading: 'Split PDF',
      faqs: [
        {
          question: 'Why does Every page hit the file limit?',
          answer: 'The tool caps each run at 30 output PDFs and 80 MB total. For a PDF with more than 30 pages, pick Every N pages or enter batches of up to 30 groups in Custom ranges.',
        },
        {
          question: 'Why is a custom range marked invalid?',
          answer: 'Count pages from physical PDF page 1 including cover sheets, write ascending ranges such as 3–6, use commas inside one output file, and use semicolons between files.',
        },
        {
          question: 'Why are Break after page buttons missing?',
          answer: 'Visual break buttons appear for PDFs with 2 to 30 pages. Longer files hide the toggle row so you can type intervals or Custom ranges directly.',
        },
        {
          question: 'How are split files named and downloaded?',
          answer: 'Every page saves -page-N.pdf while Every N pages and Custom ranges save -part-N.pdf. Multi-file runs also provide Download all (.zip) named -split.zip.',
        },
      ],
      relatedSlugs: ['extract-pdf-pages', 'merge-pdf', 'delete-pdf-pages'],
    },
  },
};

export default editorial;
