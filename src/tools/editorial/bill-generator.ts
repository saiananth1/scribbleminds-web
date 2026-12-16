import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Simple Bill Generator — Line Items, Tax & TXT',
      description: 'Total pipe-separated item quantities and unit prices with customizable percentage tax into a plain-text bill ready to copy or save as bill.txt.',
    },
    marketing: {
      subtitle: 'Enter item names, quantities, and unit prices separated by pipes to calculate subtotal, tax, and total in dollars.',
      howToHeading: 'Calculate and export a simple bill',
      howToSteps: [
        'Type each charge as Item | Qty | Price in Line items, one entry per line.',
        'Select Simple Bill Generator, then adjust Tax rate (%) in the workspace if needed.',
        'Review Subtotal, Tax, and TOTAL, then select Copy output or Download for bill.txt.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Automatic quantity defaults',
          body: 'Uses a quantity of 1 whenever the middle column is blank or zero, so single-unit items only need a price.',
        },
        {
          icon: 'file-text',
          title: 'Instant subtotal and tax breakdown',
          body: 'Computes Subtotal, formatted tax percentage, and TOTAL in dollars without extra business or header fields.',
        },
      ],
      faqsHeading: 'Simple Bill Generator questions',
      faqs: [
        {
          question: 'What happens if I omit quantity or enter 0 in the middle column?',
          answer: 'A missing, blank, or zero quantity defaults to 1, so Ceramic mug | 0 | 14.50 bills as x1 at $14.50. Delete the line completely if an item should not appear on the bill.',
        },
        {
          question: 'Can I add business and customer names, switch currency, or print a PDF?',
          answer: 'Simple Bill Generator formats dollar ($) amounts only without party names or a print button. Switch to Receipt Generator or Invoice Generator when you need From/To headers, currency codes, or Print / Save as PDF.',
        },
        {
          question: 'Why does clearing Tax rate (%) show 0.0% instead of 8.0%?',
          answer: 'The field initializes at 8, but clearing the number box passes an empty value that evaluates to 0%. Enter 0 intentionally for tax-exempt bills or type your exact tax percentage.',
        },
      ],
      relatedSlugs: ['receipt-generator', 'invoice-generator', 'vat-calculator'],
    },
  },
};

export default editorial;
