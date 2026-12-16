import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Ratio Calculator — Simplify & Split Totals',
      description: 'Simplify any value pair to lowest terms, read each share of the total, and split a target total into matching scaled parts.',
    },
    marketing: {
      subtitle: 'Enter two values to simplify their ratio, check each share of the total, and split any target total into matching parts.',
      howToHeading: 'Simplify a ratio and split a total',
      howToSteps: [
        'Enter First value and Second value, starting from 16 and 9.',
        'Set Scale total to 100 for a full split, or clear it to skip the scaled rows.',
        'Select Ratio Calculator and read Simplified, share of total, and the scaled parts.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Lowest-terms simplification with decimals',
          body: 'Reduces pairs by greatest common divisor after scaling decimals, so 12.5 and 7.5 simplify cleanly to 5:3.',
        },
        {
          icon: 'grid',
          title: 'Proportional split of any target total',
          body: 'Divides Scale total to by the same shares, so 16 and 9 split 100 into 64 and 36 without manual cross-multiplication.',
        },
        {
          icon: 'info',
          title: 'Share of total beside every result',
          body: 'Shows the first value as a one-decimal share, so 16 and 9 read 64.0 percent for the first part.',
        },
      ],
      faqsHeading: 'Ratio Calculator questions',
      faqs: [
        {
          question: 'What does the Simplified row tell me?',
          answer: 'It reduces both values to the smallest whole-number pair with the same relationship. The defaults 16 and 9 are already at their simplest, so the row reads 16:9.',
        },
        {
          question: 'How is the scaled split calculated?',
          answer: 'Each part keeps its share of the combined total. With 16 and 9 splitting 100, the shares are 16 parts and 9 parts of 25, giving 64 and 36.',
        },
        {
          question: 'What happens with zero, blank, or negative entries?',
          answer: 'Negative entries count as zero, and a cleared field also counts as zero. When both values are zero there is no total to share, so the share reads as a dash and the split rows stay hidden.',
        },
        {
          question: 'Should I use this or Proportion Calculator for a missing value?',
          answer: 'Use Ratio Calculator to simplify a pair or split a known total. Use Proportion Calculator when three values are known and a fourth must be solved.',
        },
      ],
      relatedSlugs: ['proportion-calculator', 'fraction-calculator', 'percentage-calculator'],
    },
  },
};

export default editorial;
