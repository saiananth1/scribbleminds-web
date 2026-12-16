import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Break-Even Calculator — Units & Revenue',
      description: 'Find break-even units and revenue from fixed costs, unit price, and variable cost, with units rounded up and margin refusals explained.',
    },
    marketing: {
      subtitle: 'Enter fixed costs, unit price, and variable cost per unit to find how many units cover your costs.',
      howToHeading: 'Find your break-even volume',
      howToSteps: [
        'Enter overhead in Total fixed costs.',
        'Enter Unit selling price and Variable cost per unit.',
        'Select Calculate Break-Even to read margin per unit, units, and revenue.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Round-up unit counts',
          body: 'Fractional results round up to whole units, so 10,001 in fixed costs still reports 334 units at a 30.00 contribution.',
        },
        {
          icon: 'shield',
          title: 'Margin refusal with a message',
          body: 'A price at or below variable cost stops with Unit selling price must exceed variable unit cost instead of guessing.',
        },
        {
          icon: 'check',
          title: 'Floor-tolerant cost entries',
          body: 'Empty or negative fixed costs report 0 units, while a negative variable cost floors to zero.',
        },
      ],
      faqsHeading: 'Break-Even Calculator questions',
      faqs: [
        {
          question: 'Why does the tool refuse when price equals variable cost?',
          answer: 'Equal values leave a zero contribution margin, so no volume ever covers fixed costs. The price must strictly exceed variable cost per unit to compute units.',
        },
        {
          question: 'Why did 10,001 in fixed costs give the same 334 units as 10,000?',
          answer: 'Units round up, so any remainder needs one more whole unit. Both 10,000 and 10,001 divided by a 30.00 contribution land on 334 units.',
        },
        {
          question: 'Does break-even revenue include tax?',
          answer: 'No. Rows show only Contribution Margin / Unit, Break-even Units, and Break-even Revenue as plain numbers with no currency symbol, tax, or target-profit rows.',
        },
      ],
      relatedSlugs: ['profit-margin', 'markup-calculator', 'discount-calculator'],
    },
  },
};

export default editorial;
