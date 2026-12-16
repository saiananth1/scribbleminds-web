import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Markup Calculator — Pricing Markup & Margin',
      description: 'Derive retail markup and gross margin from cost and sale price, with guarded zero-cost handling and whole percents trimmed cleanly.',
    },
    marketing: {
      subtitle: 'Enter cost and sale price to read markup percent, gross margin percent, and gross profit together.',
      howToHeading: 'Price a markup from cost',
      howToSteps: [
        'Enter your unit spend in Cost.',
        'Enter the ticket amount in Sale price.',
        'Select Calculate Markup to read the Gross Profit, Gross Margin, and Markup rows.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Keystone check built in',
          body: 'Doubling cost to price shows Margin 50% with Markup 100%, the classic keystone reference for retail pricing.',
        },
        {
          icon: 'shield',
          title: 'Zero-cost infinity guard',
          body: 'Cost 0 returns Markup 0% instead of Infinity or NaN, with Gross Margin 100% and profit equal to price.',
        },
        {
          icon: 'info',
          title: 'Loss pricing stays visible',
          body: 'Pricing below cost keeps negative rows, such as cost 80 at price 60 reading Margin -33.33% with Markup -25%.',
        },
      ],
      faqsHeading: 'Markup Calculator questions',
      faqs: [
        {
          question: 'What is the difference between margin and markup here?',
          answer: 'Both use profit of Sale price minus Cost, but Gross Margin divides by Sale price and Markup divides by Cost. At cost 60 and price 100 that means 40% versus 66.67%.',
        },
        {
          question: 'Why does zero cost show Markup 0% instead of an error?',
          answer: 'Dividing by zero cost would be infinity, so the tool guards that case to Markup 0% with Gross Margin 100%. An empty Cost reads as 0 and lands on the same guard.',
        },
        {
          question: 'What happens if I price below cost?',
          answer: 'Rows stay negative instead of erroring: cost 80 with Sale price 60 reports Gross Profit -20.00, Gross Margin -33.33%, and Markup -25%.',
        },
      ],
      relatedSlugs: ['profit-margin', 'discount-calculator', 'break-even-calculator'],
    },
  },
};

export default editorial;
