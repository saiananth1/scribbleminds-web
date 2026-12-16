import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CAGR Calculator — Annualized Growth Rate',
      description: 'Compute compound annual growth rate from starting and ending balances over fractional years, with USD rows and trimmed rate precision.',
    },
    marketing: {
      subtitle: 'Enter starting balance, ending balance, and years to annualize the compound growth between them.',
      howToHeading: 'Annualize growth between balances',
      howToSteps: [
        'Enter the opening balance in Initial value.',
        'Enter Ending value and the period in Years.',
        'Select Calculate CAGR to read the Start Value, End Value, Years, and CAGR rows.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Fractional-year periods',
          body: 'Years accepts decimals such as 2.5, so a rise from 10,000 to 15,000 annualizes to 17.61% per year.',
        },
        {
          icon: 'info',
          title: 'Declines stay negative',
          body: 'An ending balance below the start reports a negative rate, such as 10,000 to 5,000 over five years at -12.94%.',
        },
        {
          icon: 'check',
          title: 'Floored inputs never error',
          body: 'Blank, zero, or negative entries floor to 0.01 balances and 0.1 years instead of refusing with an error.',
        },
      ],
      faqsHeading: 'CAGR Calculator questions',
      faqs: [
        {
          question: 'Why is doubling money in 7 years only about 10.41%?',
          answer: 'CAGR compounds, so 10,000 to 20,000 over 7 years annualizes to 10.41% rather than splitting 100% into seven equal parts. The row shows 10.409% with an extra decimal.',
        },
        {
          question: 'What happens if I leave Years at 0?',
          answer: 'Years floors to 0.1, which annualizes the defaults to an extreme 46,858.83% per year. Enter the full period, including decimals such as 2.5, for a realistic rate.',
        },
        {
          question: 'Does CAGR show volatility along the way?',
          answer: 'No. It describes only the smoothed rate connecting the two balances. Start and End Values display with a USD prefix and two decimals regardless of currency.',
        },
      ],
      relatedSlugs: ['compound-interest', 'sip-calculator', 'simple-interest'],
    },
  },
};

export default editorial;
