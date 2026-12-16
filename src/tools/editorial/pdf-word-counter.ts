import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Count Words and Characters in Any PDF',
      description:
        'Upload a PDF and get per-page plus total word and character counts with a page summary, ideal for essays, reports and applications.',
    },
    marketing: {
      subtitle:
        'Drop in a PDF to see its page count plus per-page and total word and character counts in one clear table.',
      howToHeading: 'Count the words in a PDF',
      howToSteps: [
        'Select Choose PDF and pick one PDF from your device.',
        'Select Count PDF Words to run the count on the chosen file.',
        'Read the Page, Words and Characters table for each page plus the Total row and the page summary.',
      ],
      features: [
        {
          icon: 'text',
          title: 'Per-page breakdown',
          body: 'Each page gets its own Words and Characters entry, so a long section or a short closing page stands out at once.',
        },
        {
          icon: 'file-text',
          title: 'Total row plus summary',
          body: 'The Total row adds every page together while the summary line states pages and words, ready to quote for a brief.',
        },
        {
          icon: 'search',
          title: 'Scanned pages stay visible',
          body: 'Pages without selectable text report zero words, which flags scans that need a typed export before counting.',
        },
      ],
      faqsHeading: 'PDF Word Counter questions',
      faqs: [
        {
          question: 'What exactly does the results table show?',
          answer:
            'You get one row per page with its word and character counts, closed by a Total row. A short summary line above the table states the page count alongside the total words.',
        },
        {
          question: 'Why does a scanned PDF show zero words?',
          answer:
            'The counter reads the selectable text inside the file. A scan that is only pictures holds no selectable text, so those pages report zero.',
        },
        {
          question: 'Do blank pages or headings change the total?',
          answer:
            'Blank pages add a zero row and leave the total unchanged. Headings, lists and captions count like body text because every separated word adds one.',
        },
        {
          question: 'Can I use this total for an assignment word count?',
          answer:
            'Yes, when the marker counts the PDF as written. Check whether headings or references are excluded first, then quote the Total row for the matching scope.',
        },
      ],
      relatedSlugs: ['pdf-to-text', 'pdf-inspector', 'pdf-page-counter'],
    },
  },
};

export default editorial;
