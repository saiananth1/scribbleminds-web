import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Weighted Average Calculator — Grades & Mixes',
      description: 'Combine uneven scores into one fair mean. Paste value and weight pairs line by line, then read total weight, weighted sum, and mean.',
    },
    marketing: {
      subtitle: 'Paste value and weight pairs line by line to blend uneven scores into one fair average with the total weight shown.',
      howToHeading: 'Combine weighted pairs into one fair mean',
      howToSteps: [
        'Type each score and its weight as two numbers per line in Value,Weight pairs (one per line).',
        'Separate the two numbers with a comma, space, or colon, leaving blank lines where you like.',
        'Select Compute Weighted Mean, then read Total Weight, Weighted Sum, and Weighted Mean.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Heavy lines pull the mean most',
          body: 'Each value is multiplied by its own weight before dividing by total weight, so a final counts more than a quiz.',
        },
        {
          icon: 'check',
          title: 'Half-filled lines are skipped',
          body: 'Blank rows and lines missing a number are ignored, so only complete pairs shape the total weight and mean.',
        },
        {
          icon: 'info',
          title: 'Three results explain the math',
          body: 'Total Weight, Weighted Sum, and Weighted Mean appear together, so you can check the inputs before quoting the mean.',
        },
      ],
      faqsHeading: 'Weighted Average questions',
      faqs: [
        {
          question: 'Which separators can I use between a value and its weight?',
          answer: 'Commas, spaces, colons, and semicolons all work, and each line holds one pair. Mixing styles across lines is fine because every row is split the same way.',
        },
        {
          question: 'Why did a line not change my result?',
          answer: 'Rows missing a value or a weight are skipped, and blank rows are ignored. Only lines holding two numbers join the total weight.',
        },
        {
          question: 'What do Total Weight and Weighted Sum tell me?',
          answer: 'Total Weight adds every weight, and Weighted Sum adds every value times its weight. The mean is the sum divided by the total, so larger weights tug it toward their values.',
        },
        {
          question: 'What if my weights add to zero?',
          answer: 'The tool needs a nonzero total before it can divide, so include at least one pair with a weight above zero. All-zero weights leave nothing to average.',
        },
      ],
      relatedSlugs: ['average-calculator', 'proportion-calculator', 'fraction-calculator'],
    },
  },
};

export default editorial;
