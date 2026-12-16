import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Color Converter — HEX, RGB, HSL & Contrast',
      description: 'Convert HEX and rgb() colors to uppercase HEX, RGB, and HSL, preview a swatch, and check 4.5:1 WCAG AA contrast on white and black.',
    },
    marketing: {
      subtitle: 'Translate a typed HEX or rgb() value into HEX, RGB, and HSL while checking contrast against pure white and black.',
      howToHeading: 'Convert a color and check contrast',
      howToSteps: [
        'Type a 3- or 6-digit hex or rgb() string into HEX or rgb() color.',
        'Select Inspect Color to parse and convert the value.',
        'Read HEX, RGB, HSL, and the white/black contrast rows in Output.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Three CSS formats from one entry',
          body: 'Normalizes shorthand hex, 6-digit hex, and rgb(r, g, b) into uppercase HEX, RGB, and rounded HSL.',
        },
        {
          icon: 'eye',
          title: 'Fixed white and black AA check',
          body: 'Tests WCAG relative luminance against #FFFFFF and #000000 and labels ratios at 4.5:1 or higher.',
        },
      ],
      faqsHeading: 'Color Converter questions',
      faqs: [
        {
          question: 'Which color strings are accepted in HEX or rgb() color?',
          answer: 'Enter 3- or 6-digit hex with or without #, or rgb(r, g, b) values. Named colors, hsl(), and 4- or 8-digit hex codes are rejected with an error, while an empty field defaults to #2251ff.',
        },
        {
          question: 'What happens if I paste an rgba() value with transparency?',
          answer: 'The parser reads only the first three RGB numbers, clamps each between 0 and 255, and drops the fourth alpha value without blending it against a backdrop.',
        },
        {
          question: 'Does this check WCAG AAA or 3:1 large text thresholds?',
          answer: 'No. Both contrast rows compare the unrounded ratio solely against the 4.5:1 WCAG AA normal-text threshold on #FFFFFF and #000000. Use Contrast Checker for custom pairs and 3:1 or 7:1 rows.',
        },
      ],
      relatedSlugs: ['contrast-checker', 'palette-generator', 'gradient-generator'],
    },
  },
};

export default editorial;
