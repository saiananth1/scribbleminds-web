import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Savings Goal Timeline — Months to Target',
      description: 'See how many months it takes to reach a savings target from your current balance, monthly deposits, and APY with monthly compounding.',
    },
    marketing: {
      subtitle: 'Enter your target, current balance, and monthly deposit to see exactly how many months stand between you and your savings goal.',
      howToHeading: 'Find your savings timeline',
      howToSteps: [
        'Enter your target in Target goal ($) and your current balance in Already saved ($).',
        'Set Monthly savings ($) and Annual APY (%).',
        'Select Calculate Timeline to read Months Needed and Years Needed.',
      ],
      features: [
        {
          icon: 'trending',
          title: 'Monthly compounding timeline',
          body: 'Applies Annual APY (%) as a monthly rate and adds each deposit after interest, so higher rates shorten the count.',
        },
        {
          icon: 'check',
          title: 'Already-there answer',
          body: 'When Already saved ($) covers Target goal ($), the result reads zero months with no remaining target.',
        },
        {
          icon: 'sliders',
          title: 'Deposit sensitivity check',
          body: 'Raise Monthly savings ($) to watch Months Needed fall, revealing whether extra deposits or a higher rate helps more.',
        },
      ],
      faqsHeading: 'Savings Goal Timeline Calculator questions',
      faqs: [
        {
          question: 'How does Annual APY (%) change the timeline?',
          answer: 'Each month the balance earns one twelfth of Annual APY (%) before your deposit lands. Entering zero turns the plan into plain division, rounded up to whole months.',
        },
        {
          question: 'What happens when Already saved ($) already covers Target goal ($)?',
          answer: 'The tool reports zero months with Remaining Target at zero. No deposits are needed because the goal is already met.',
        },
        {
          question: 'Why does the timeline stop instead of growing forever?',
          answer: 'The count stops at 1200 months even if the balance has not reached the goal. Raising Monthly savings ($) or Annual APY (%) brings the timeline back in range.',
        },
        {
          question: 'Can Monthly savings ($) be zero?',
          answer: 'The field floors at one dollar, so a blank or zero entry still simulates a one-dollar monthly deposit. Growth then comes almost entirely from interest on Already saved ($).',
        },
      ],
      relatedSlugs: ['compound-interest', 'sip-calculator', 'inflation-calculator'],
    },
  },
};

export default editorial;
