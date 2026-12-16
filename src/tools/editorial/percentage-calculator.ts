import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Percentage Calculator — X% of Y, Share & Change',
      description: 'Compute X% of Y, what percent X is of Y, and the percentage change from X to Y simultaneously up to four decimal places.',
    },
    marketing: {
      subtitle: 'Enter Value A and Value B to see all three percentage formulas calculated side by side in a single table.',
      howToHeading: 'Calculate three percentage formulas at once',
      howToSteps: [
        'Enter Value A, starting from 25.',
        'Select Calculate %, then adjust Value B from 200 if needed.',
        'Read X% of Y, what percent X is of Y, and % change from A to B.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Three percentage modes in one pass',
          body: 'Outputs A% of B, A as a percentage of B, and percentage change from A to B together without switching calculator tabs.',
        },
        {
          icon: 'sliders',
          title: 'Up to four decimal places',
          body: 'Formats non-integer answers up to four decimal places while omitting trailing zeros on clean values such as 50 or 12.5%.',
        },
        {
          icon: 'info',
          title: 'Infinity symbol for zero denominators',
          body: 'Displays ∞ instead of crashing when Value B is zero in the share row or Value A is zero in the change row.',
        },
      ],
      faqsHeading: 'Percentage Calculator questions',
      faqs: [
        {
          question: 'Which input goes in Value A vs. Value B for "X% of Y"?',
          answer: 'Value A is the percentage rate (X) and Value B is the base number (Y). With defaults Value A = 25 and Value B = 200, the first row returns 25% of 200 = 50.',
        },
        {
          question: 'Why does a row show ∞ instead of a number?',
          answer: 'Clearing a number field leaves it as 0. Dividing by zero outputs ∞: when Value B is 0 the "what % of B" row shows ∞, and when Value A is 0 the "% change from A to B" row shows ∞.',
        },
        {
          question: 'What if I only want initial-to-new increase or decrease with difference?',
          answer: 'Percentage Calculator already gives "% change from A to B", while Percentage Change Calculator adds the signed absolute difference row and refuses a zero initial value.',
        },
      ],
      relatedSlugs: ['percentage-change', 'proportion-calculator', 'ratio-calculator'],
    },
  },
};

export default editorial;
