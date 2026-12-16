import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Rule of 72: Estimate Investment Doubling Time',
      description:
        'Enter an annual return rate to see Rule of 72 doubling years beside the exact logarithmic result, and compare rates side by side.',
    },
    marketing: {
      subtitle:
        'See how many years it takes savings to double at any return rate, with a quick estimate and an exact check.',
      howToHeading: 'Estimate doubling time in seconds',
      howToSteps: [
        'Enter your expected return in Annual return rate (%).',
        'Select Calculate Doubling Time to run the estimate.',
        'Read the Rule of 72 row beside the exact logarithmic row to judge the gap.',
      ],
      features: [
        {
          icon: 'zap',
          title: 'Side-by-side estimate and exact figure',
          body: 'Compares 72 divided by your rate with the exact compounding result, so you see how close the shortcut lands.',
        },
        {
          icon: 'trending',
          title: 'Instant sense of rate changes',
          body: 'Raise the rate and watch doubling years fall, which makes small return differences easy to feel.',
        },
      ],
      faqsHeading: 'Rule of 72 questions',
      faqs: [
        {
          question: 'How close is the Rule of 72 answer to the exact one?',
          answer:
            'Very close at single-digit rates. At an 8% return the shortcut gives 9.00 years while the exact compounding row reads about 9.01 years.',
        },
        {
          question: 'What happens with very low or very high rates?',
          answer:
            'Rates below 0.1 are treated as 0.1, so tiny inputs still return a figure. At high rates the shortcut drifts further from the exact row, which stays the reliable reference.',
        },
        {
          question: 'Does this tool handle monthly contributions or inflation?',
          answer:
            'No. It models a single steady rate compounding untouched. For contributions use the compound interest or savings goal calculators.',
        },
      ],
      relatedSlugs: ['compound-interest', 'savings-goal', 'inflation-calculator'],
    },
  },
};

export default editorial;
