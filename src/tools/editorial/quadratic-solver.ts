import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Quadratic Equation Solver with Roots',
      description:
        'Enter coefficients a, b and c to see the discriminant plus two real or complex roots, including repeated roots, computed instantly in your browser.',
    },
    marketing: {
      subtitle:
        'Type the three coefficients of any quadratic equation and read the discriminant with both roots clearly shown.',
      howToHeading: 'Solve your equation',
      howToSteps: [
        'Enter each number into Coefficient a, Coefficient b and Coefficient c, using the sample values to check the layout.',
        'Confirm Coefficient a holds a non-zero number, since zero turns the entry into a straight-line sum.',
        'Select Solve Equation, then read the discriminant line followed by each root underneath.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Discriminant reading on every run',
          body: 'Each result states whether the discriminant is positive, zero or negative, so the root count is clear before reading values.',
        },
        {
          icon: 'sliders',
          title: 'Real and complex answers in one place',
          body: 'Positive discriminants give two real roots. Zero gives one repeated root. Negative values give a real plus imaginary pair.',
        },
        {
          icon: 'check',
          title: 'Zero-coefficient guard for proper quadratics',
          body: 'The first coefficient must stay non-zero, keeping the entry a true quadratic and blocking straight-line entries early.',
        },
      ],
      faqsHeading: 'Quadratic Solver questions',
      faqs: [
        {
          question: 'What does the discriminant tell me about my answers?',
          answer:
            'A positive discriminant means two separate real roots. Zero means one repeated root shared by both answer rows. A negative reading means the answers form a complex pair instead of points on the number line.',
        },
        {
          question: 'Why does the tool refuse my entry when the first coefficient is zero?',
          answer:
            'Zero removes the squared term, so the entry stops being quadratic. Enter any non-zero number in the first box and run the solver again.',
        },
        {
          question: 'What do complex roots mean for homework?',
          answer:
            'They appear when the discriminant is negative and no real number satisfies the equation. Copy the pair exactly as shown, keeping the real and imaginary parts together.',
        },
        {
          question: 'Why do I see one root instead of two?',
          answer:
            'A zero discriminant folds both answers into a single repeated value. Treat it as one answer that counts twice when showing your working.',
        },
      ],
      relatedSlugs: ['scientific-calculator', 'exponent-calculator', 'fraction-calculator'],
    },
  },
};

export default editorial;
