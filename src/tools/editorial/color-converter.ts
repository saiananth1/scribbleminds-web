import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'HEX to RGB & HSL Converter with Contrast',
      description: 'Enter a HEX or rgb() color to see HEX, RGB, and HSL values plus WCAG AA contrast ratios against fixed white and black.',
    },
    marketing: {
      subtitle: 'Type a HEX or rgb() color starting at #2251ff to inspect its converted formats and contrast against white and black.',
      howToHeading: 'Convert one color and read contrast',
      howToSteps: [
        'Type a color into HEX or rgb() color, starting at #2251ff.',
        'Select Inspect Color.',
        'Read the HEX, RGB, and HSL rows, then the contrast rows against white and black.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Three formats from one input',
          body: 'Reports the color as uppercase HEX, an rgb() triple, and an hsl() triple with the hue rounded to whole degrees.',
        },
        {
          icon: 'eye',
          title: 'Two fixed contrast pairings',
          body: 'Shows the ratio against #FFFFFF and #000000 side by side, each labelled WCAG AA Pass at 4.5 or Fail AA.',
        },
      ],
      faqsHeading: 'Color Converter questions',
      faqs: [
        {
          question: 'Does it accept hsl() text or color names?',
          answer: 'No. Only 6-digit HEX and rgb(r, g, b) convert; hsl() text, names like red, and 8-digit hex are refused with Enter a valid HEX (#2251ff) or rgb(r, g, b) color.',
        },
        {
          question: 'What happens when the field is empty?',
          answer: 'An empty field falls back to the brand blue #2251ff instead of erroring, giving the same HEX, RGB, and HSL rows as typing it.',
        },
        {
          question: 'Do the contrast rows describe my whole page?',
          answer: 'No. Both rows compare your color against fixed white and fixed black only. To test two custom colors against each other, use the Contrast Checker instead.',
        },
        {
          question: 'How should I read the HSL row?',
          answer: 'It prints hue in whole degrees with saturation and lightness as percentages, such as hsl(227, 100%, 57%) for the starting blue.',
        },
      ],
      relatedSlugs: ['contrast-checker', 'palette-generator', 'color'],
    },
  },
};

export default editorial;
