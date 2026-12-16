import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Modular Type Scale Calculator — px & rem',
      description: 'Build an eight-step modular type scale from a base font size and ratio, with every step listed in pixels and rem for headings and text.',
    },
    marketing: {
      subtitle: 'Pick a base size and ratio to generate eight harmonious steps from small text up to display headings.',
      howToHeading: 'Generate a modular type scale',
      howToSteps: [
        'Set Base font size in pixels, starting at 16.',
        'Choose a Scale ratio such as 1.250 Major Third and select Generate Scale.',
        'Copy the px and rem values for each step into your type tokens.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Eight named steps per scale',
          body: 'Lists xs, sm, base, lg, xl, 2xl, 3xl, and 4xl at exponents -2 through 5 from your base size.',
        },
        {
          icon: 'file-text',
          title: 'Pixels and rem side by side',
          body: 'Formats pixels to two decimals and rem to three decimals, always dividing by 16 no matter which base you choose.',
        },
      ],
      faqsHeading: 'Type Scale questions',
      faqs: [
        {
          question: 'What happens with a base below 10?',
          answer: 'The base is floored at 10 pixels, so entries like 8 still build the scale from a 10px base and report Base 10px in the meta line.',
        },
        {
          question: 'Why did clearing the base give 10px?',
          answer: 'A cleared field collects as null, which reads as 0 and rises to the 10px floor. Missing or non-numeric entries instead fall back to 16.',
        },
        {
          question: 'Can I type a custom ratio?',
          answer: 'The control lists seven named ratios from 1.125 Major Second to 1.618 Golden Ratio. A ratio below 1.05 is floored to 1.05 before the scale builds.',
        },
      ],
      relatedSlugs: ['clamp-generator', 'px-to-rem', 'spacing-calculator'],
    },
  },
};

export default editorial;
