import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Loan Calculator — Monthly Payment & Total Cost',
      description: 'Calculate fixed-rate monthly loan payments, total repayment, and total interest from principal, APR, and term years with plain-number output.',
    },
    marketing: {
      subtitle: 'Test loan amounts, annual interest rates, and repayment terms to compare monthly payments against total interest paid.',
      howToHeading: 'Calculate loan payment and total interest',
      howToSteps: [
        'Enter the borrowed amount in Loan amount.',
        'Set Annual interest rate (%) and Term (years).',
        'Select Calculate Loan to inspect Monthly Payment, Total Repayment, and Total Interest.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Instant term sensitivity checks',
          body: 'Change Term (years) while keeping Loan amount and APR fixed to weigh smaller monthly bills against higher lifetime interest.',
        },
        {
          icon: 'check',
          title: 'Safe range floors on blank inputs',
          body: 'Floors Loan amount and Term (years) at 1 and clamps negative rates to 0, preventing division-by-zero errors on edits.',
        },
        {
          icon: 'file-text',
          title: 'Currency-neutral tabular output',
          body: 'Outputs Monthly Payment, Total Repayment, and Total Interest as two-decimal numbers without locking you into one currency.',
        },
      ],
      faqsHeading: 'Loan & EMI Calculator questions',
      faqs: [
        {
          question: 'How does Loan & EMI Calculator differ from EMI Calculator?',
          answer: 'Loan & EMI Calculator floors Term (years) at 1 year and prints plain two-decimal numbers without a currency symbol. EMI Calculator accepts fractional tenures down to 1 month (0.05 years) and formats rows with a $ prefix.',
        },
        {
          question: 'Does Total Repayment round the monthly payment first?',
          answer: 'No. Total Repayment multiplies the unrounded monthly payment by Term (years) × 12 before rounding both Total Repayment and Total Interest to two decimal places.',
        },
        {
          question: 'Can I compare a 0% promotional financing offer?',
          answer: 'Yes. Set Annual interest rate (%) to 0 to split Loan amount evenly across all monthly installments with 0.00 in Total Interest.',
        },
      ],
      relatedSlugs: ['emi-calculator', 'mortgage-calculator', 'simple-interest'],
    },
  },
};

export default editorial;
