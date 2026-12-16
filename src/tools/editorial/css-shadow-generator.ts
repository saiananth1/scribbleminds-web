import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Box Shadow Generator — Soft CSS Elevation',
      description: 'Tune offset, blur, spread, color, and opacity sliders to build a soft outer CSS box-shadow, then copy the one-line declaration.',
    },
    marketing: {
      subtitle: 'Set the X and Y offsets, blur, spread, color, and opacity to preview a soft outer shadow and copy it.',
      howToHeading: 'Build a soft outer shadow',
      howToSteps: [
        'Set Offset X, Offset Y, Blur, and Spread in pixels.',
        'Set Shadow color and Opacity between 0 and 1.',
        'Select Generate Shadow and copy the box-shadow declaration.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Whole-pixel lengths, free opacity',
          body: 'Rounds offsets, blur, and spread to whole pixels with blur held at zero or above, while opacity stays unrounded between 0 and 1.',
        },
        {
          icon: 'copy',
          title: 'One outer shadow per line',
          body: 'Emits a single outer shadow with four lengths plus an rgba() color, ready to paste onto cards, buttons, or dialogs.',
        },
      ],
      faqsHeading: 'Box Shadow Generator questions',
      faqs: [
        {
          question: 'Can it make an inset shadow?',
          answer: 'No. The output never contains the inset keyword, even with negative offsets, so inner shadows must be written by hand.',
        },
        {
          question: 'Why does pure black come out blue-gray?',
          answer: 'Any color channel that parses to 0 falls back to the 5, 28, 44 channels, so black renders inside rgba(5, 28, 44, opacity) rather than true neutral black.',
        },
        {
          question: 'What if I clear a number field?',
          answer: 'Cleared fields fall back to their starting values instead of reading as zero, so re-enter the number if the preview suddenly looks flat.',
        },
      ],
      relatedSlugs: ['text-shadow-generator', 'glassmorphism-generator', 'neo-brutalism-generator'],
    },
  },
};

export default editorial;
