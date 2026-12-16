import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Box Shadow Maker — Soft CSS Depth',
      description: 'Shape a soft outer box shadow with offset, blur, spread, color, and opacity controls, then copy the ready-to-paste declaration for cards and buttons.',
    },
    marketing: {
      subtitle: 'Tune offset, blur, spread, color, and opacity to preview a soft outer shadow and copy the declaration.',
      howToHeading: 'Shape a soft outer shadow',
      howToSteps: [
        'Set Offset X, Offset Y, Blur, and Spread to shape the lift.',
        'Pick Color and set Opacity to tune the softness.',
        'Select Shadow Generator and copy the box-shadow declaration.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Whole-number shaping with clamped softness',
          body: 'Offsets and spread round to whole numbers while blur stays at zero or above and opacity stays within its range.',
        },
        {
          icon: 'copy',
          title: 'Single declaration plus live swatch',
          body: 'Emits one outer box-shadow line with a blended color value and shows it on a white preview card for review.',
        },
      ],
      faqsHeading: 'Shadow Generator questions',
      faqs: [
        {
          question: 'Can it build an inner shadow?',
          answer: 'No. Every output is an outer shadow with no inset keyword, so inner effects need to be written by hand.',
        },
        {
          question: 'Why does my near-black shadow look blue-gray?',
          answer: 'Colors that fail to parse fall back to a deep blue-gray tone. Re-enter the color value when the swatch looks off.',
        },
        {
          question: 'What happens when I clear a number field?',
          answer: 'Cleared fields return to their starting values instead of reading as empty. Type the value again when the preview looks unchanged.',
        },
      ],
      relatedSlugs: ['color', 'contrast-checker', 'css-button-generator'],
    },
  },
};

export default editorial;
