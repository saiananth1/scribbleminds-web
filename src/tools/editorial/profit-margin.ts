import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Profit Margin Calculator — Margin vs. Markup',
      description: 'Compare gross margin and markup side by side from selling price and unit cost, with profit, guarded zero-cost markup, and trimmed percentages.',
    },
    marketing: {
      subtitle: 'Enter selling price and unit cost to compare gross margin against markup and read the gross profit.',
      howToHeading: 'Compare margin and markup',
      howToSteps: [
        'Enter the charged amount in Selling price.',
        'Enter the per-unit spend in Unit cost.',
        'Select Calculate Margin to read the Gross Profit, Gross Margin, and Markup rows.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Margin and markup side by side',
          body: 'Divides the same profit by price for margin and by cost for markup, so the 40 versus 66.67 gap stays explicit.',
        },
        {
          icon: 'shield',
          title: 'Zero-cost markup guard',
          body: 'A zero Unit cost reports Markup 0% instead of infinity, while Gross Margin reads 100% on any positive price.',
        },
        {
          icon: 'check',
          title: 'Trimmed whole-number percents',
          body: 'Whole results display as 40% rather than 40.00%, while fractional margins keep up to two decimals.',
        },
      ],
      faqsHeading: 'Profit Margin Calculator questions',
      faqs: [
        {
          question: 'Why are margin and markup different on the same sale?',
          answer: 'Margin divides profit by Selling price while markup divides by Unit cost. Cost 60 sold for 100 gives Margin 40% but Markup 66.67% from divisors 100 and 60.',
        },
        {
          question: 'What does the tool show when unit cost is zero?',
          answer: 'Markup reports 0% as a guard value instead of infinity, and Gross Margin reads 100% with Gross Profit equal to Selling price. Do not read the 0% as a missing calculation.',
        },
        {
          question: 'Can margin be negative?',
          answer: 'Yes. Selling below cost produces negative Gross Profit and negative percentages, such as cost 80 with price 60 showing Margin -33.33% and Markup -25%.',
        },
      ],
      relatedSlugs: ['markup-calculator', 'discount-calculator', 'break-even-calculator'],
    },
  },
};

export default editorial;
