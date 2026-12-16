import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Discount Calculator — Sale Price & Savings',
      description: 'Find sale savings and final price from original price and percent off, with over-100% rates clamped and every row shown to two decimals.',
    },
    marketing: {
      subtitle: 'Enter the original price and discount percent to see the saving and the final sale price in three rows.',
      howToHeading: 'Calculate a discounted price',
      howToSteps: [
        'Enter the sticker amount in Original price.',
        'Enter the percent off in Discount (%).',
        'Select Calculate Discount to read the Original Price, Discount, and Final Price rows.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Rate clamp at 0–100',
          body: 'Rates above 100 read as 100 and negatives as 0, so the final price never drops below zero from percent alone.',
        },
        {
          icon: 'check',
          title: 'Exact fractional-rate labels',
          body: 'A rate such as 12.5 keeps its decimal in the Discount row label while savings and final round to two decimals.',
        },
        {
          icon: 'info',
          title: 'No-tax plain-number output',
          body: 'Rows show Original Price, Discount, and Final Price as plain numbers with no tax, shipping, or currency symbol.',
        },
      ],
      faqsHeading: 'Discount Calculator questions',
      faqs: [
        {
          question: 'What happens if I enter a discount above 100%?',
          answer: 'The rate clamps to 100, so a 150% entry on 100 shows Discount (100%) of -100.00 and Final Price 0.00. Negative rates clamp to 0 the same way.',
        },
        {
          question: 'Why does a 0% discount show -0.00 in the Discount row?',
          answer: 'The saving always carries a minus prefix, so zero saving displays as -0.00 while Final Price equals Original Price. It is formatting, not a charge.',
        },
        {
          question: 'Do the rows include tax or shipping?',
          answer: 'No. Output covers only Original Price, Discount, and Final Price as plain numbers with no currency symbol. Add tax, shipping, or fees separately afterward.',
        },
      ],
      relatedSlugs: ['markup-calculator', 'profit-margin', 'vat-calculator'],
    },
  },
};

export default editorial;
