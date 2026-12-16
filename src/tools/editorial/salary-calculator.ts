import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Salary Converter — Hourly, Weekly & Monthly Pay',
      description: 'Turn an annual salary and weekly hours into hourly, weekly, bi-weekly, and monthly gross pay on a fixed 52-week year.',
    },
    marketing: {
      subtitle: 'Enter annual pay and typical weekly hours to break one salary into hourly, weekly, bi-weekly, and monthly gross figures.',
      howToHeading: 'Break annual pay into pay periods',
      howToSteps: [
        'Enter gross yearly pay in Annual salary.',
        'Enter your usual schedule in Hours per week.',
        'Select Convert Salary to read the hourly line plus the Hourly, Weekly, Bi-weekly, Monthly, and Annual rows.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Fixed 52-week year breakdown',
          body: 'Divides the annual figure by 52, 26, and 12 for weekly, bi-weekly, and monthly rows, so 52,000 always reads 1,000 weekly.',
        },
        {
          icon: 'info',
          title: 'Hours move only the hourly row',
          body: 'Weekly, bi-weekly, and monthly rows divide the annual salary directly; only the hourly figure uses Hours per week.',
        },
        {
          icon: 'check',
          title: 'Floored inputs never refuse',
          body: 'Empty or negative salaries floor to 0 and hours below 1 floor to 1, so the table always completes without errors.',
        },
      ],
      faqsHeading: 'Salary Calculator questions',
      faqs: [
        {
          question: 'Why does changing hours leave weekly pay unchanged?',
          answer: 'Weekly pay divides the annual salary by 52 regardless of hours. Hours only feed the hourly row as annual divided by hours times 52, so 70,000 at 37.5 hours reads 35.90 hourly with weekly staying 1,346.15.',
        },
        {
          question: 'What counts as a year in this calculation?',
          answer: 'A hard-coded 52-week year with no overtime, tax, benefit, or unpaid-leave adjustment. Every figure is gross pay before deductions, shown as a bare number with no currency symbol.',
        },
        {
          question: 'Can I start from an hourly rate instead?',
          answer: 'No, there is no hourly-rate field. Multiply instead: a 50 rate at 40 hours means entering 104,000, which recovers exactly 50.00 hourly with 2,000.00 weekly.',
        },
      ],
      relatedSlugs: ['tip-calculator', 'loan-calculator', 'mortgage-calculator'],
    },
  },
};

export default editorial;
