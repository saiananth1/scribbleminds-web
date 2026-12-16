import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Delete Blank or Unwanted PDF Pages',
      description:
        'Drop empty sheets from a PDF automatically, or switch to Ranges mode and list the pages to remove. The rest are saved into a tidy cleaned copy.',
    },
    marketing: {
      subtitle:
        'Clear filler pages out of a scanned handout or drop the pages you name, and keep the rest in one tidy file.',
      howToHeading: 'Delete the pages you do not need',
      howToSteps: [
        'Open your PDF through Choose file(s).',
        'Keep Mode set to blank, or switch it to ranges and type the pages into Pages (e.g. 2-4, 9).',
        'Select PDF Delete Blank and download the cleaned copy, checking how many pages were kept.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Two ways to trim',
          body: 'Blank-page cleanup drops empty sheets on its own. Ranges mode drops exactly the pages you list.',
        },
        {
          icon: 'file-text',
          title: 'Readable pages stay untouched',
          body: 'Remaining pages keep their text and order in a new file, so the cleaned copy reads exactly like the original.',
        },
        {
          icon: 'check',
          title: 'Never left with nothing',
          body: 'If a choice would remove every page, the tool refuses and keeps the file whole instead of saving an empty document.',
        },
      ],
      faqsHeading: 'PDF Delete Blank questions',
      faqs: [
        {
          question: 'What counts as a blank page?',
          answer:
            'A page with no readable text on it. A sheet that looks empty but holds only a picture without text may be treated as blank, so skim the cleaned copy before sharing it.',
        },
        {
          question: 'How do I list pages in Ranges mode?',
          answer:
            'Type page numbers into the Pages field, using commas for single pages and dashes for spans. The pages you list are dropped and everything else stays in order.',
        },
        {
          question: 'What does the result tell me?',
          answer:
            'The result reports how many pages the file had and how many were kept. Download the cleaned copy and check that the right sheets are gone.',
        },
        {
          question: 'Can I get the removed pages back?',
          answer:
            'The cleaned file holds only the kept pages. Keep your original file if you may need a dropped sheet later.',
        },
      ],
      relatedSlugs: ['delete-pdf-pages', 'extract-pdf-pages', 'organize-pdf'],
    },
  },
};

export default editorial;
