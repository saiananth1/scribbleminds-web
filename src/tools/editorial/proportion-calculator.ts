import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Proportion Solver: Find Missing Value',
      description:
        'Solve the missing fourth value of a proportion with cross-multiplication. Enter the known pair plus one number and read the fourth value right away.',
    },
    marketing: {
      subtitle:
        'Enter the three numbers you know from a ratio pair and get the missing fourth value right away.',
      howToHeading: 'Solve a proportion in three entries',
      howToSteps: [
        'Enter A as 16 and B as 9 for the complete known pair.',
        'Enter C as 1920 for the known member of the second pair.',
        'Select Solve Proportion and read the missing value, 1080 for these entries.',
      ],
      features: [
        {
          icon: 'zap',
          title: 'Instant cross-multiplication',
          body: 'Multiplies the diagonal pair and divides by the remaining entry, so three inputs return the fourth without manual algebra.',
        },
        {
          icon: 'eye',
          title: 'Full ratio shown with the answer',
          body: 'The result line restates all four numbers in order, making it easy to check the pairing before copying the answer.',
        },
        {
          icon: 'info',
          title: 'Clear signal when A is empty or zero',
          body: 'Leaving A at zero gives no answer, which flags a missing first entry before you trust the output.',
        },
      ],
      faqsHeading: 'Proportion Calculator questions',
      faqs: [
        {
          question: 'Which number goes in each of A, B, and C?',
          answer:
            'Put the complete known pair in A and B, then put the lone known number from the second pair in C. The tool answers the missing partner of C.',
        },
        {
          question: 'What happens if I leave A at zero?',
          answer:
            'The tool needs a nonzero first entry because the answer divides by A. Enter the actual first number of the known pair instead.',
        },
        {
          question: 'Can I enter decimals?',
          answer:
            'Yes. All three fields accept whole and decimal entries, and uneven answers keep up to four decimal places.',
        },
        {
          question: 'How can I check the answer?',
          answer:
            'Multiply the diagonal pairs and compare them. With the defaults, both diagonals total 17280, which confirms the pairing.',
        },
      ],
      relatedSlugs: ['ratio-calculator', 'fraction-calculator', 'percentage-calculator'],
    },
  },
};

export default editorial;
