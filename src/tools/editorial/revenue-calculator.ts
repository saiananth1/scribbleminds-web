import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Revenue Calculator — Price × Units Total',
      description: 'Multiply unit price by units sold to project gross revenue instantly, with USD rows for price, volume, and total on one result table.',
    },
    marketing: {
      subtitle: 'Enter a unit price and a sales volume to project gross revenue and compare pricing scenarios side by side.',
      howToHeading: 'Project gross revenue from price and volume',
      howToSteps: [
        'Enter the selling price in Unit price ($).',
        'Enter the expected quantity in Units sold.',
        'Select Calculate Revenue to read the Unit Price, Units Sold, and Total Revenue rows.',
      ],
      features: [
        {
          icon: 'trending',
          title: 'Price times volume in one run',
          body: 'Multiplies the two inputs into Total Revenue, so price 49 with 250 units reports USD 12,250.00 in one run.',
        },
        {
          icon: 'sliders',
          title: 'Instant scenario comparisons',
          body: 'Change either input and run again to compare price points, since each run recomputes the total from the current entries.',
        },
        {
          icon: 'check',
          title: 'Negatives floor to zero',
          body: 'Negative entries floor to zero, so clearing a field reports USD 0.00 instead of an error or a negative total.',
        },
      ],
      faqsHeading: 'Revenue Calculator questions',
      faqs: [
        {
          question: 'What does Total Revenue include?',
          answer: 'Only unit price multiplied by units sold. It is gross revenue with nothing subtracted. Subtract costs separately to reach profit.',
        },
        {
          question: 'What happens when an input is zero or negative?',
          answer: 'Negative entries floor to zero. A zero in either field reports USD 0.00, so the total never prints negative.',
        },
        {
          question: 'Why do the money rows always show USD?',
          answer: 'Unit Price and Total Revenue always prefix USD with two decimals. The prefix is formatting only, so convert foreign prices to dollars before comparing.',
        },
        {
          question: 'How do I compare two price points?',
          answer: 'Run the first price and volume and note Total Revenue. Change an input and run again. Each run recomputes from the current entries only.',
        },
      ],
      relatedSlugs: ['profit-margin', 'markup-calculator', 'break-even-calculator'],
    },
  },
};

export default editorial;
