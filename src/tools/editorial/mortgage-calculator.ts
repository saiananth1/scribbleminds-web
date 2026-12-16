import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Mortgage Calculator — Payment & Loan Interest',
      description: 'Estimate fixed-rate monthly mortgage payments, total repayment, and lifetime interest from principal, annual rate, and loan term in years.',
    },
    marketing: {
      subtitle: 'Enter your home loan amount, annual interest rate, and term in years to compare monthly principal-and-interest costs across schedules.',
      howToHeading: 'Estimate your monthly mortgage payment',
      howToSteps: [
        'Enter the borrowed amount in Mortgage principal.',
        'Set Annual interest rate (%) and Loan term (years).',
        'Select Calculate Mortgage to review Monthly Payment, Total Repayment, and Total Interest.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Principal and interest breakdown',
          body: 'Separates Monthly Payment from Total Repayment and Total Interest so you see how much goes toward borrowing cost.',
        },
        {
          icon: 'zap',
          title: 'Zero-interest fallback built in',
          body: 'Setting Annual interest rate (%) to 0 switches cleanly to equal monthly principal splits with zero total interest.',
        },
        {
          icon: 'info',
          title: 'Plain-number en-US formatting',
          body: 'Formats output rows to two decimal places without a currency symbol, letting you model loans in any currency.',
        },
      ],
      faqsHeading: 'Mortgage Payment Calculator questions',
      faqs: [
        {
          question: 'Does Monthly Payment include property taxes, insurance, or PMI?',
          answer: 'No. This calculator estimates fixed-rate principal and interest only. Property taxes, homeowners insurance, HOA dues, and private mortgage insurance must be added separately to budget your full housing payment.',
        },
        {
          question: 'What happens if I leave a field blank or enter zero?',
          answer: 'Blank inputs read as zero before range floors apply: Mortgage principal floors to 1, Loan term (years) floors to 1, and Annual interest rate (%) clamps to 0 for an even principal split.',
        },
        {
          question: 'Does shortening Loan term (years) round partial years?',
          answer: 'No. Total months equal Loan term (years) multiplied by 12 without rounding, and Total Repayment multiplies the unrounded monthly payment by that exact month count before rounding to cents.',
        },
      ],
      relatedSlugs: ['loan-calculator', 'emi-calculator', 'compound-interest'],
    },
  },
};

export default editorial;
