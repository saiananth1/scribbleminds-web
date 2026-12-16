import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Simple Interest Calculator — Loan Total',
      description: 'Estimate flat-rate loan interest and total repayment from principal, annual rate, and years, with separate Principal, Interest, and Total rows.',
    },
    marketing: {
      subtitle: 'Enter principal, annual rate, and years to see flat interest earned and the total amount due.',
      howToHeading: 'Calculate flat interest on a loan',
      howToSteps: [
        'Enter the starting amount in Principal ($).',
        'Set Annual rate (%) and the term in Years.',
        'Select Calculate Interest to read Principal, Simple Interest, and Total Amount.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Flat-rate math without compounding',
          body: 'Multiplies principal by rate by years, so each year adds the same interest instead of growing the balance.',
        },
        {
          icon: 'check',
          title: 'Blanks and negatives count as zero',
          body: 'Empty or negative entries floor to zero, so the table still reports Principal, Simple Interest, and Total Amount.',
        },
        {
          icon: 'info',
          title: 'Half-year terms supported',
          body: 'Years accepts halves such as 2.5, and the rate accepts quarter steps for finer loan or deposit terms.',
        },
      ],
      faqsHeading: 'Simple Interest Calculator questions',
      faqs: [
        {
          question: 'How is simple interest different from compound interest?',
          answer: 'Simple interest applies the rate to the original principal every year. Compound interest reapplies it to the growing balance, so use the compound calculator when earnings join the principal.',
        },
        {
          question: 'What does Total Amount include?',
          answer: 'Total Amount adds Simple Interest to the original Principal. It covers no fees or extra charges, so add those separately when comparing lender quotes.',
        },
        {
          question: 'Does this tool show monthly payments?',
          answer: 'No. It reports lump-sum Interest and Total only. For equal monthly installments, run the loan calculator instead.',
        },
      ],
      relatedSlugs: ['compound-interest', 'loan-calculator', 'cagr-calculator'],
    },
  },
};

export default editorial;
