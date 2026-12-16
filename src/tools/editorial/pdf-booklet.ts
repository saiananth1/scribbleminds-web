import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Impose PDF Pages Into a Foldable Booklet',
      description:
        'Turn a PDF into 2-up booklet spreads in folding order with blank backs added automatically. Print duplex, fold, and staple into a booklet.',
    },
    marketing: {
      subtitle:
        'Reorder any PDF into folding spreads so you can print both sides, fold the stack, and get pages in reading order.',
      howToHeading: 'Impose the booklet and print it',
      howToSteps: [
        'Select Choose PDF and open the document you want to fold into a booklet.',
        'Check the source page order, since short files gain blank backs to complete each fold.',
        'Select Impose Booklet, then download the imposed spreads and print them duplex before folding.',
      ],
      features: [
        {
          icon: 'book',
          title: 'Spreads already in folding order',
          body: 'First and last pages share a sheet, so the folded stack reads front to back without manual sorting.',
        },
        {
          icon: 'layers',
          title: 'Short files pad cleanly',
          body: 'Page counts round up to full sheets with blank backs, so every fold still lines up.',
        },
        {
          icon: 'copy',
          title: 'Ready for duplex printing',
          body: 'Each output sheet holds two source pages side by side for two-sided printing and stapling.',
        },
      ],
      faqsHeading: 'PDF Booklet FAQs',
      faqs: [
        {
          question: 'What happens if my page count is not a multiple of four?',
          answer:
            'Blank backs fill the missing slots, so the folded sheets still line up and read in order.',
        },
        {
          question: 'How do I print the imposed file?',
          answer:
            'Print two-sided with flipping on the short edge, then fold the stack and staple the spine.',
        },
        {
          question: 'Does the tool change my text or images?',
          answer:
            'No. Pages are placed two to a sheet at a smaller size, but the content itself stays the same.',
        },
        {
          question: 'Can I fold a one-page flyer into a booklet?',
          answer:
            'Yes. The single page shares its sheet with blank backs, which makes a thin folded booklet.',
        },
      ],
      relatedSlugs: ['pdf-n-up', 'pdf-reverse', 'pdf-extract-odd-even'],
    },
  },
};

export default editorial;
