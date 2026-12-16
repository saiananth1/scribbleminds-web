import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Delete PDF Pages — Remove Unwanted Pages',
      description:
        'Tick the pages you want gone from a PDF and save a new file with the rest in order. Your original stays untouched.',
    },
    marketing: {
      subtitle:
        'Tick the pages you want removed and save what is left. The kept pages stay in their original order.',
      artworkVariant: 'pdf-pages',
      howToHeading: 'Delete pages and keep the rest',
      howToSteps: [
        'Select Choose PDF and open one unlocked PDF.',
        'Preview each page, then tick every page you want removed.',
        'Leave at least one page unticked, select Delete selected pages, then download the new file.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Checked means gone',
          body: 'Tick the pages you want removed. The rest save in their original order.',
        },
        {
          icon: 'eye',
          title: 'Preview before you tick',
          body: 'Open any page to look closely first. Blank backs of scans are easy to spare.',
        },
        {
          icon: 'shield',
          title: 'You cannot save an empty file',
          body: 'The tool stops you if every page is ticked. Untick one page, then save.',
        },
      ],
      faqsHeading: 'Delete PDF Pages FAQs',
      faqs: [
        {
          question: 'Can I delete every page from a PDF?',
          answer:
            'No. Leave at least one page unticked so the result stays valid. If you only want a few pages, Extract PDF Pages can be quicker.',
        },
        {
          question: 'Does deleting pages change my original file?',
          answer:
            'No. Your original stays as it is. The tool saves a separate file with only the kept pages.',
        },
        {
          question: 'What size and page limits apply?',
          answer:
            'The tool takes one unlocked PDF up to 20 MB and 100 pages. Saved results can reach 80 MB. Unlock password-protected files first.',
        },
        {
          question: 'Do bookmarks, forms, or signatures survive?',
          answer:
            'Page content and text carry over in order. Bookmarks, form fields, and signatures may not, so keep the original when they matter.',
        },
      ],
      relatedSlugs: ['extract-pdf-pages', 'split-pdf', 'organize-pdf'],
    },
  },
};

export default editorial;
