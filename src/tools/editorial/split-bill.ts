import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Split Bill Calculator — Even Shares With Tip',
      description:
        'Enter the total bill, tip rate, and headcount to see the tip, grand total, and exact per-person share in one clear table.',
    },
    marketing: {
      subtitle:
        'Divide the check plus tip evenly so every diner sees the fair per-person share before paying.',
      howToHeading: 'Split the check evenly',
      howToSteps: [
        'Enter the check amount in Total bill.',
        'Enter the tip rate in Tip (%) and the headcount in People splitting.',
        'Select Split Bill to read the Subtotal, Tip, Total Bill, and Per Person rows.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Tip scales straight off the total',
          body: 'The tip equals bill times rate over 100, so a 120 bill at 10 gives a 12.00 tip and a 132.00 total.',
        },
        {
          icon: 'check',
          title: 'Headcount rounds to whole diners',
          body: 'Fractional entries round to the nearest whole person with a floor of one, so shares always divide by real diners.',
        },
        {
          icon: 'info',
          title: 'Five-row table names each share',
          body: 'One table shows Subtotal, Tip, Total Bill, and Per Person with the headcount in the label, plus a per-person headline.',
        },
      ],
      faqsHeading: 'Split Bill questions',
      faqs: [
        {
          question: 'What does the Per Person row actually divide?',
          answer:
            'The grand total of bill plus tip divided by the rounded headcount. At the defaults of 120, 10, and 4, each share reads 33.00 from a 132.00 total.',
        },
        {
          question: 'What happens if I leave the total bill at zero?',
          answer:
            'The table still completes with zeros across every row. A zero bill means zero tip and zero total no matter the rate or headcount.',
        },
        {
          question: 'Why did my headcount change after I typed it?',
          answer:
            'The count rounds to the nearest whole number. A 2.5 entry becomes 3 diners.',
        },
        {
          question: 'Can I split uneven shares or keep tax separate?',
          answer:
            'No. The tool adds one tip to the entered amount and divides the total evenly. Add tax to the bill first if the check excludes it.',
        },
      ],
      relatedSlugs: ['tip-calculator', 'salary-calculator', 'loan-calculator'],
    },
  },
};

export default editorial;
