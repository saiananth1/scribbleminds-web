import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'ROAS Calculator — Ad Spend Return & Profit',
      description: 'Divide attributed revenue by ad spend to read the ROAS multiple and net over spend when reviewing campaign profit.',
    },
    marketing: {
      subtitle: 'Compare attributed revenue against ad spend to see your return multiple and leftover profit for every campaign.',
      howToHeading: 'Calculate your ROAS in seconds',
      howToSteps: [
        'Enter total attributed sales in Attributed revenue, starting from 12000.',
        'Enter total campaign cost in Ad spend, starting from 3000.',
        'Select Calculate ROAS to read ROAS and Net Over Ad Spend.',
      ],
      features: [
        {
          icon: 'trending',
          title: 'ROAS multiple beside net remainder',
          body: 'Reads revenue divided by spend as a single multiple, with Net Over Ad Spend showing what remains after covering ad cost.',
        },
        {
          icon: 'check',
          title: 'Calm handling of zero revenue',
          body: 'Keeps zero and blank revenue at zero instead of erroring, so a campaign with no attributed sales still returns a readable result.',
        },
        {
          icon: 'sliders',
          title: 'Small spend guard for empty fields',
          body: 'Holds a tiny minimum for ad spend, so an empty spend field still produces a result instead of stopping.',
        },
      ],
      faqsHeading: 'ROAS Calculator questions',
      faqs: [
        {
          question: 'What does the ROAS row mean?',
          answer: 'It divides Attributed revenue by Ad spend. A campaign with 12000 revenue on 3000 spend reads 4.00. That means four units of revenue for each unit of spend.',
        },
        {
          question: 'What does Net Over Ad Spend tell me?',
          answer: 'It subtracts Ad spend from Attributed revenue. It shows cash left before product costs and fees. Use it with margins to judge true profit.',
        },
        {
          question: 'What happens if I clear a field or enter zero?',
          answer: 'Cleared revenue counts as zero and still returns a result. Cleared spend uses a floor of 0.01 to avoid dividing by zero.',
        },
      ],
      relatedSlugs: ['ctr-calculator', 'cpc-calculator', 'cpm-calculator'],
    },
  },
};

export default editorial;
