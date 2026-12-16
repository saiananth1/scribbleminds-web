import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Sales Commission Payout — Rate to Earnings',
      description:
        'Enter total sales and a commission rate to instantly see the payout beside echoed sales and rate in a three-row result table.',
    },
    marketing: {
      subtitle:
        'Enter total sales and a commission rate to read the payout beside the inputs in one short result table.',
      howToHeading: 'Calculate a sales payout',
      howToSteps: [
        'Enter the closed deal total in Total sales ($).',
        'Enter the agreed percent in Commission rate (%).',
        'Select Calculate Commission to read Sales Amount, Rate, and Commission Earned.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Rate math stays visible',
          body: 'Payout equals sales times rate over 100, so 25000 at 8 reads USD 2,000.00 beside echoed inputs.',
        },
        {
          icon: 'shield',
          title: 'Negative entries floor at zero',
          body: 'Sales or rate below zero counts as zero, so a stray minus sign reports no payout instead of a negative amount.',
        },
        {
          icon: 'info',
          title: 'Three-row result names each figure',
          body: 'One table shows Sales Amount, Rate, and Commission Earned with a payout headline, ready to paste into a pay note.',
        },
      ],
      faqsHeading: 'Commission Calculator questions',
      faqs: [
        {
          question: 'What does the headline figure represent?',
          answer:
            'The payout from sales times rate over 100. At the defaults of 25000 and 8, the headline reads Commission: USD 2,000.00 and the Commission Earned row matches it.',
        },
        {
          question: 'What happens with zero or negative entries?',
          answer:
            'Negative sales or rate counts as zero before the multiply, so the payout reads zero. Zero sales also pays zero at any rate.',
        },
        {
          question: 'Does the tool handle tiered rates or taxes?',
          answer:
            'No. It applies one flat rate to the whole sales figure and shows no tax rows. Split the sales into bands yourself and run each band separately for a tiered plan.',
        },
        {
          question: 'How are decimals shown in the result?',
          answer:
            'Money rows always carry two decimals, such as USD 25,000.00 for the default sales. The Rate row echoes the entry as typed with a percent sign, so 8.5 stays 8.5%.',
        },
      ],
      relatedSlugs: ['revenue-calculator', 'conversion-rate', 'profit-margin'],
    },
  },
};

export default editorial;
