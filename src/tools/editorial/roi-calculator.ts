import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'ROI Calculator — Net Profit & Return Rate',
      description: 'Compare amount invested with amount returned to see net profit, ROI percent, and return multiple in one three-row result table.',
    },
    marketing: {
      subtitle: 'Enter the amount invested and the amount returned to see net profit, ROI percent, and return multiple side by side.',
      howToHeading: 'Calculate net profit and ROI percent',
      howToSteps: [
        'Enter the money put in under Amount invested.',
        'Enter the total received under Amount returned.',
        'Select Calculate ROI to read the Net Profit, ROI (%), and Return Multiple rows.',
      ],
      features: [
        {
          icon: 'trending',
          title: 'Profit, percent, and multiple together',
          body: 'One run reports Net Profit, ROI (%), and Return Multiple, so a single gain reads as cash, rate, and scale at once.',
        },
        {
          icon: 'info',
          title: 'Losses stay negative',
          body: 'An amount returned below the stake prints a negative Net Profit and a negative ROI (%), keeping losing positions signed.',
        },
        {
          icon: 'check',
          title: 'Plain-number two-decimal rows',
          body: 'Net Profit prints to two decimals with no currency symbol, and Return Multiple always shows two decimals.',
        },
      ],
      faqsHeading: 'ROI Calculator questions',
      faqs: [
        {
          question: 'What does Return Multiple add beside ROI (%)?',
          answer: 'The multiple shows scale: a multiple of 1.45 means each unit invested came back as 1.45 units. ROI (%) shows the same gain as a rate. Read both when stakes differ in size.',
        },
        {
          question: 'What happens when Amount invested is zero or cleared?',
          answer: 'The run stops and asks for an invested amount above zero. Dividing by zero leaves ROI undefined, so enter any positive stake to see all three rows.',
        },
        {
          question: 'Why is my ROI negative?',
          answer: 'A negative ROI means Amount returned sits below Amount invested. Net Profit prints negative on the same run. Fold every cost into Amount invested so the rate reflects the full outlay.',
        },
        {
          question: 'Does the result account for time, fees, or tax?',
          answer: 'No. The tool compares the two totals exactly as entered, with no holding period or deductions. Annualize multi-year growth separately when time matters.',
        },
      ],
      relatedSlugs: ['percentage-change', 'cagr-calculator', 'profit-margin'],
    },
  },
};

export default editorial;
