import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Tip Calculator — Bill Total & Per-Person Share',
      description: 'Enter the bill, tip percent, and party size to see the tip, grand total, and each person\u2019s share in one five-row table.',
    },
    marketing: {
      subtitle: 'Enter the bill, tip percent, and party size to split the grand total fairly across the whole table.',
      howToHeading: 'Split the bill with tip',
      howToSteps: [
        'Enter the check amount in Bill amount.',
        'Enter the gratuity rate in Tip (%) and the headcount in People.',
        'Select Calculate Tip to read the Subtotal, Tip, Total Bill, and Per Person rows.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Tip scales straight off the bill',
          body: 'The tip equals bill times percent over 100, so an 80 bill at 15 reads a 12.00 tip and a 92.00 total.',
        },
        {
          icon: 'check',
          title: 'Party size rounds to whole diners',
          body: 'Fractional counts round to the nearest whole person with a floor of one, so every share divides by real diners.',
        },
        {
          icon: 'info',
          title: 'Five-row result names each share',
          body: 'One table shows Subtotal, Tip, Total Bill, and Per Person with the headcount in the label, plus a per-person headline.',
        },
      ],
      faqsHeading: 'Tip Calculator questions',
      faqs: [
        {
          question: 'What does the Per Person row actually divide?',
          answer: 'The grand total of bill plus tip divided by the rounded party size. At the defaults of 80, 15, and 2, each share reads 46.00 from a 92.00 total.',
        },
        {
          question: 'What happens if I leave the bill at zero?',
          answer: 'The table still completes with zeros across every row. A zero bill means zero tip and zero total no matter the percent or party size.',
        },
        {
          question: 'Why did my party size change after I typed it?',
          answer: 'The count rounds to the nearest whole number and never drops below one. A 2.5 entry becomes 3 diners, and anything under one becomes one.',
        },
        {
          question: 'Does the result include tax or uneven shares?',
          answer: 'No. The tool adds one tip to the entered amount and divides the total evenly. Add tax to the bill first if the check excludes it.',
        },
      ],
      relatedSlugs: ['split-bill', 'salary-calculator', 'loan-calculator'],
    },
  },
};

export default editorial;
