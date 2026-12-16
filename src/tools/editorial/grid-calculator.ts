import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Column Grid Calculator — Widths and CSS',
      description: 'Enter a container width, column count, and gap to get the exact column width plus a copy-ready CSS grid block with max-width.',
    },
    marketing: {
      subtitle: 'Set container width, columns, and gap to read the exact column width and copy the CSS repeat block.',
      howToHeading: 'Calculate grid column width',
      howToSteps: [
        'Set Container width in pixels, starting at 1200.',
        'Set Columns starting at 12 and Gap starting at 24 in the workspace.',
        'Select 8px Grid Calculator, then read the Column width row and copy the CSS block.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Exact width to two decimals',
          body: 'Computes container minus total gap divided by columns, printing two decimals, so 1200px with 12 columns and 24px gap gives 78.00px.',
        },
        {
          icon: 'copy',
          title: 'Copy-ready CSS block',
          body: 'Emits the repeat(), gap, and max-width lines together so layouts shrink gracefully inside the container width.',
        },
      ],
      faqsHeading: 'Grid Calculator questions',
      faqs: [
        {
          question: 'Why is my column width negative?',
          answer: 'A gap wider than the container overflows the math without any refusal: 100px with 24 columns and a 24px gap reports -18.83px. Narrow the gap or widen the container.',
        },
        {
          question: 'Do fractional columns work?',
          answer: 'Columns round first, so 12.6 becomes 13 columns and 1200px with a 24px gap reports 70.15px.',
        },
        {
          question: 'What are the clamps?',
          answer: 'The container floors at 100px, columns cap at 24, and negative gaps rise to 0px. Empty fields settle at 100px, 1 column, and 0px gap.',
        },
      ],
      relatedSlugs: ['spacing-calculator', 'viewport-calculator', 'clamp-generator'],
    },
  },
};

export default editorial;
