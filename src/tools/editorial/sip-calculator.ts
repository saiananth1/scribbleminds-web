import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SIP Calculator — Monthly Investment Growth',
      description: 'Estimate systematic monthly SIP investment value, total invested capital, and compounded returns using start-of-month deposits and annual return rate.',
    },
    marketing: {
      subtitle: 'Enter a recurring monthly deposit, expected annual return, and investment horizon to project total SIP wealth over time.',
      howToHeading: 'Project monthly SIP returns',
      howToSteps: [
        'Set your recurring deposit in Monthly contribution ($).',
        'Enter Expected return (%) and Duration (years).',
        'Select Calculate SIP to inspect Invested, Estimated Returns, and Total Value.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Start-of-month annuity timing',
          body: 'Applies the annuity-due formula so each monthly deposit compounds immediately from the start of the month.',
        },
        {
          icon: 'layers',
          title: 'Capital vs. returns breakdown',
          body: 'Shows Invested principal alongside Estimated Returns and Total Value in USD so compounding share stays clear.',
        },
        {
          icon: 'zap',
          title: 'Zero-return boundary check',
          body: 'Entering 0 in Expected return (%) outputs Invested equal to Total Value with USD 0.00 in Estimated Returns.',
        },
      ],
      faqsHeading: 'Monthly SIP Investment Calculator questions',
      faqs: [
        {
          question: 'Does this SIP projection count monthly deposits at the start or end of each month?',
          answer: 'It uses the annuity-due formula, treating each contribution as deposited at the start of the month so the first deposit compounds for all months and the final deposit compounds for one month.',
        },
        {
          question: 'Does the SIP calculator support an upfront lump sum or annual step-up?',
          answer: 'No. Every month uses the same flat Monthly contribution ($). If you also have an upfront Initial principal, use Compound Interest Calculator instead.',
        },
        {
          question: 'What happens if I enter more than 60 years in Duration (years)?',
          answer: 'The input field suggests 1 to 60 years, though the calculation itself only floors Duration (years) at 1 and accepts custom values or decimals without throwing an error.',
        },
      ],
      relatedSlugs: ['compound-interest', 'cagr-calculator', 'savings-goal'],
    },
  },
};

export default editorial;
