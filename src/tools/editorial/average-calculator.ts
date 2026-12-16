import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Average Calculator — Mean, Sum, Min & Max',
      description: 'Paste numbers with commas, spaces, or line breaks to get count, sum, mean, min, and max in one table, rounded to four decimals.',
    },
    marketing: {
      subtitle: 'Paste a list of numbers and read the count, sum, average, lowest, and highest values in a single results table.',
      howToHeading: 'Average a pasted list of numbers',
      howToSteps: [
        'Paste or type your values into Numbers, separated by commas, spaces, or line breaks.',
        'Keep adding values on new lines; every separator starts a fresh entry for the summary.',
        'Select Compute Average to read Count, Sum, Mean, Min, and Max in the results table.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Count, sum, mean, min, and max together',
          body: 'One run returns all five summary rows plus a headline mean, so a quiz average and its range appear without extra math.',
        },
        {
          icon: 'sliders',
          title: 'Flexible separators, stray words skipped',
          body: 'Commas, spaces, semicolons, and line breaks all split entries, while stray words are skipped so only real numbers count.',
        },
        {
          icon: 'info',
          title: 'Four-decimal rounding with clean totals',
          body: 'Each figure rounds to four decimals, keeping long test-score averages readable while whole sums stay exact.',
        },
      ],
      faqsHeading: 'Average Calculator questions',
      faqs: [
        {
          question: 'Which separators can I use between numbers?',
          answer: 'Commas, spaces, semicolons, and line breaks all split the paste into entries. Mixing them in one paste still gives a single summary table.',
        },
        {
          question: 'What does the Mean row tell me?',
          answer: 'Mean is the sum divided by the count of recognized numbers. The headline repeats that pair so you can spot the average without scanning rows.',
        },
        {
          question: 'Why is my count lower than the items I pasted?',
          answer: 'Only recognized numbers enter the summary, so stray words or empty gaps never inflate the count. Add at least one number and the table appears with all five rows.',
        },
      ],
      relatedSlugs: ['weighted-average', 'percentage-calculator', 'unit-price'],
    },
  },
};

export default editorial;
