import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Compound Interest Calculator — Monthly Savings',
      description: 'Project future balance, total contributions, and compound interest earned from initial principal, annual rate, years, monthly deposit, and frequency.',
    },
    marketing: {
      subtitle: 'Project future savings from your starting deposit, monthly contribution, annual rate, horizon, and compounding frequency.',
      howToHeading: 'Project savings and compound growth',
      howToSteps: [
        'Enter your starting balance in Initial principal.',
        'Set Annual interest rate (%), Years, Monthly contribution, and Compounding.',
        'Select Project Growth to compare Future Balance, Total Contributions, and Total Interest Earned.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Three compounding schedules',
          body: 'Switch Compounding between Monthly (12), Quarterly (4), and Annually (1) to measure how crediting intervals shift ending growth.',
        },
        {
          icon: 'layers',
          title: 'Deposits separated from interest',
          body: 'Splits Future Balance into Total Contributions and Total Interest Earned so you see how much growth came from compounding.',
        },
        {
          icon: 'check',
          title: 'Bounded 1-to-100-year horizon',
          body: 'Clamps Years between 1 and 100 while allowing zero or custom Monthly contribution amounts for pure lump-sum checks.',
        },
      ],
      faqsHeading: 'Compound Interest Calculator questions',
      faqs: [
        {
          question: 'Why can Quarterly or Annual compounding show a higher balance when Monthly contribution is above zero?',
          answer: 'Each month in the simulation adds Monthly contribution first, then applies the full period rate (rate ÷ compounding periods) at each compounding boundary—meaning deposits made mid-quarter or mid-year earn the full boundary rate in that period. With Monthly contribution set to 0, Monthly compounding beats Quarterly and Annually as expected.',
        },
        {
          question: 'Are taxes, account fees, and inflation deducted from Future Balance?',
          answer: 'No. Projections assume the constant Annual interest rate (%) you enter with no taxes, management fees, or inflation adjustments subtracted from the balance.',
        },
        {
          question: 'Can I project a lump sum with no ongoing monthly deposits?',
          answer: 'Yes. Set Monthly contribution to 0 and adjust Initial principal, Annual interest rate (%), Years, and Compounding to compare pure lump-sum growth.',
        },
      ],
      relatedSlugs: ['sip-calculator', 'savings-goal', 'cagr-calculator'],
    },
  },
};

export default editorial;
