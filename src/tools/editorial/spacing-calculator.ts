import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: '8pt Spacing Scale Generator — Design Tokens',
      description: 'Turn a base spacing unit into a nine-step token scale in pixels and rem, from tight half-step gaps to roomy section breaks.',
    },
    marketing: {
      subtitle: 'Set one base unit in pixels to build nine proportional spacing tokens with px and rem values.',
      howToHeading: 'Build a proportional spacing scale',
      howToSteps: [
        'Set Base spacing unit in pixels, starting at 8.',
        'Select Build Scale.',
        'Copy the px and rem token values into your design tokens.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Nine multipliers from one base',
          body: 'Steps run 0.5x through 12x your unit, with token names showing the multiplier so a 2 token means twice the base.',
        },
        {
          icon: 'file-text',
          title: 'Rem values for every token',
          body: 'Divides each pixel step by 16 and prints three decimals, so the default base reads 0.500rem at the 1x token.',
        },
      ],
      faqsHeading: 'Spacing Calculator questions',
      faqs: [
        {
          question: 'What happens if I enter 0?',
          answer: 'The unit is floored at 2 pixels, so 0 still builds a scale and the meta line reads 2px base spacing grid. The tool throws no error.',
        },
        {
          question: 'Why do token names show multipliers?',
          answer: 'Names like 0.5 or 2 describe the multiple of your base rather than pixels, so the same token set adapts when you change the unit.',
        },
        {
          question: 'Do pixel values round?',
          answer: 'No. Pixel steps print unrounded while rem values show three decimals from division by 16, keeping both columns exact.',
        },
      ],
      relatedSlugs: ['type-scale', 'grid-calculator', 'px-to-rem'],
    },
  },
};

export default editorial;
