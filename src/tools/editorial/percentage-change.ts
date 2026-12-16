import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Percentage Change — Increase, Decrease & Delta',
      description: 'Calculate percentage increase or decrease and exact difference between an initial value and a new value, with two- and four-decimal output.',
    },
    marketing: {
      subtitle: 'Compare an initial value against a new value to see the signed difference and percentage increase or decrease.',
      howToHeading: 'Measure percentage increase or decrease',
      howToSteps: [
        'Enter Initial value, starting from 100.',
        'Select Calculate Change, then set New value from 125.',
        'Read the headline summary and the Initial, Final, Difference, and Change (%) rows.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Two-decimal headline, four-decimal table',
          body: 'Shows a signed summary up to two decimal places while displaying Initial, Final, Difference, and Change (%) up to four decimals.',
        },
        {
          icon: 'info',
          title: 'Zero-baseline error guard',
          body: 'Refuses a zero or cleared Initial value with Initial value cannot be zero. instead of returning an undefined percentage.',
        },
        {
          icon: 'check',
          title: 'Signed increase and decrease delta',
          body: 'Reports negative values in both Difference and Change (%) when New value drops below a positive Initial value.',
        },
      ],
      faqsHeading: 'Percentage Change Calculator questions',
      faqs: [
        {
          question: 'Why does Initial value 0 show an error?',
          answer: 'Percentage change divides the difference by Initial value. Leaving Initial value blank or entering 0 stops with Initial value cannot be zero. because division by zero is undefined.',
        },
        {
          question: 'Why is going from 100 to 75 (-25%) different from 75 to 100 (+33.33%)?',
          answer: 'Each run divides by its own Initial value: dropping 25 from 100 is -25%, while rising 25 from 75 is 25 / 75 = +33.33% in the headline (33.3333% in Change (%)).',
        },
        {
          question: 'How does Percentage Change behave if Initial value is negative?',
          answer: 'The formula computes (New - Initial) / Initial * 100 strictly. Moving from -50 to -25 yields a +25 Difference divided by -50, which prints -50%.',
        },
      ],
      relatedSlugs: ['percentage-calculator', 'roi-calculator', 'cagr-calculator'],
    },
  },
};

export default editorial;
