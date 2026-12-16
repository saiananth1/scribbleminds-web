import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Extract PDF Pages — Save Selected Pages',
      description: 'Tick pages in an unlocked PDF up to 20 MB and 100 pages and save them as one combined file or separate PDFs. Order follows the document.',
    },
    marketing: {
      subtitle: 'Tick the pages you want to keep and save them in document order, as one combined file or one file per page.',
      artworkVariant: 'pdf-pages',
      howToHeading: 'Keep selected pages as a new PDF',
      howToSteps: [
        'Select Choose PDF to open one unlocked PDF up to 20 MB and 100 pages.',
        'Tick each page to keep, or choose Select all and untick the rest.',
        'Keep One PDF with all chosen pages or switch to Separate PDF for each chosen page, then select Extract selected pages.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Click order never scrambles pages',
          body: 'Tick pages in any order. The new file always follows the original page order.',
        },
        {
          icon: 'layers',
          title: 'One combined file or one per page',
          body: 'Save one PDF with every keeper, or pick the separate option for one file per page plus one download of all.',
        },
        {
          icon: 'shield',
          title: 'Page sizes travel with the pages',
          body: 'Each kept page keeps its original size in the new file. Text and layout carry over unchanged.',
        },
      ],
      faqsHeading: 'Extract PDF Pages FAQs',
      faqs: [
        {
          question: 'Does extracting pages change my original PDF?',
          answer: 'No. Your original stays untouched. You download a new file with only the pages you ticked.',
        },
        {
          question: 'Can I save pages that are not next to each other?',
          answer: 'Yes. Tick any mix of pages. The new file keeps them in document order, not the order you ticked them.',
        },
        {
          question: 'How is this different from Split PDF?',
          answer: 'Use this tool to hand-pick pages into one new file. Use Split PDF when the whole file should break into parts at once.',
        },
        {
          question: 'How big can the new file be?',
          answer: 'The new file can weigh up to 80 MB, and each page keeps its original size. Bookmarks, forms, and signatures may not carry over.',
        },
      ],
      relatedSlugs: ['split-pdf', 'delete-pdf-pages', 'organize-pdf'],
    },
  },
};

export default editorial;
