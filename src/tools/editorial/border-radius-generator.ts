import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Border Radius Generator — 4-Corner CSS',
      description: 'Set each corner radius in pixels to generate a four-value CSS border-radius line in clockwise order, from soft cards to pill buttons.',
    },
    marketing: {
      subtitle: 'Enter pixel values for the four corners to copy one border-radius declaration for cards and buttons.',
      howToHeading: 'Shape four corners at once',
      howToSteps: [
        'Enter Top-Left radius in pixels, starting at 16.',
        'Enter Top-Right, Bottom-Right, and Bottom-Left values.',
        'Select Generate Radius and copy the CSS border-radius line.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Clockwise four-value output',
          body: 'Always writes top-left, top-right, bottom-right, bottom-left in that order, so asymmetric corners land exactly where you set them.',
        },
        {
          icon: 'sliders',
          title: 'Negatives clamped, fractions rounded',
          body: 'Holds every corner at zero or above and rounds to whole pixels, while non-numeric entries fall back to 16.',
        },
      ],
      faqsHeading: 'Border Radius questions',
      faqs: [
        {
          question: 'Why are all four values always shown?',
          answer: 'Equal corners are never collapsed to shorthand, so four 16px corners print as border-radius: 16px 16px 16px 16px rather than a single value.',
        },
        {
          question: 'Can I make elliptical corners?',
          answer: 'No. The tool writes pixels only with no slash form and no percent unit, so elliptical or fluid curves must be written by hand.',
        },
        {
          question: 'How do I get sharp corners?',
          answer: 'Enter an explicit 0. An empty field is not zero; it falls back to 16, so clear entries carefully when mixing square and round corners.',
        },
      ],
      relatedSlugs: ['css-shadow-generator', 'css-button-generator', 'glassmorphism-generator'],
    },
  },
};

export default editorial;
