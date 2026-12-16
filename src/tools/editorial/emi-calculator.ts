import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'EMI Calculator — Monthly Installment & Interest',
      description: 'Compute reducing-balance monthly EMI, total interest, and total payable amount from principal, annual rate, and tenure in years or fractional months.',
    },
    marketing: {
      subtitle: 'Enter your loan principal, annual interest rate, and tenure in years to check monthly EMI and total repayment.',
      howToHeading: 'Calculate your monthly EMI',
      howToSteps: [
        'Enter the borrowed balance in Principal amount.',
        'Set Annual rate (%) and loan duration in Years.',
        'Select EMI Calculator to review Monthly EMI, Total interest, and Total payable.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Six-row repayment summary',
          body: 'Displays Principal, Annual rate, Tenure with converted months, Monthly EMI, Total interest, and Total payable in one table.',
        },
        {
          icon: 'check',
          title: 'Fractional year tenure support',
          body: 'Converts Years into whole months by rounding Years × 12, so entries such as 1.5 years model an 18-month schedule.',
        },
        {
          icon: 'info',
          title: 'Zero-rate principal division',
          body: 'When Annual rate (%) is 0, EMI divides Principal amount evenly across the calculated months with $0.00 interest.',
        },
      ],
      faqsHeading: 'EMI Calculator questions',
      faqs: [
        {
          question: 'Why does entering 0 years show $∞ and $NaN?',
          answer: 'The calculator rounds Years × 12 to whole months and floors Years at 0.01, which rounds to 0 months for any value at or below 0.04. Enter at least 0.05 years (1 month) to get usable installment numbers.',
        },
        {
          question: 'Does this EMI calculation include lender origination fees or flat interest?',
          answer: 'No. Monthly EMI assumes a fixed reducing-balance interest rate across equal monthly payments. Processing fees, prepayment penalties, and GST on fees are not included in Total payable.',
        },
        {
          question: 'How are fractional tenures converted to months?',
          answer: 'Years is multiplied by 12 and rounded to the nearest whole month before calculating the installment. For example, 1.5 years becomes 18 months and displays as 1.5 year(s) (18 months) in the Tenure row.',
        },
      ],
      relatedSlugs: ['loan-calculator', 'mortgage-calculator', 'simple-interest'],
    },
  },
};

export default editorial;
