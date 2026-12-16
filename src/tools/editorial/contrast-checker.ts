import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Contrast Checker — WCAG AA & AAA Color Ratios',
      description: 'Test foreground and background hex pairs against WCAG 2.1 AA, AAA, and 3:1 UI contrast rules with pass/fail verdicts and exact ratios.',
    },
    marketing: {
      subtitle: 'Pick foreground and background colors to check exact WCAG contrast ratios across normal text, large text, and UI components.',
      howToHeading: 'Check contrast between two colors',
      howToSteps: [
        'Choose colors with Foreground and Background color.',
        'Select Contrast Checker to compute the luminance ratio.',
        'Read the five Pass and Fail rows in Output.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Five WCAG 2.1 thresholds together',
          body: 'Checks AA normal, AA large, AAA normal, AAA large, and 3:1 non-text UI ratios from one pair.',
        },
        {
          icon: 'sliders',
          title: 'Unrounded threshold comparison',
          body: 'Compares the raw luminance ratio against 3:1, 4.5:1, and 7:1 before rounding display values to two decimals.',
        },
      ],
      faqsHeading: 'Contrast Checker questions',
      faqs: [
        {
          question: 'Why can 4.50:1 still show Fail for AA normal text?',
          answer: 'Displayed numbers round to two decimal places, while the Pass or Fail verdict tests the unrounded ratio. For example, #697b70 on #ffffff displays as 4.50:1 yet sits slightly below 4.5 and fails.',
        },
        {
          question: 'Does the tool accept transparent colors or text sizes?',
          answer: 'No. Both color pickers output solid six-digit hex values without alpha, and there is no font-size control, so match the 4.5:1 or 3:1 row to your text size manually.',
        },
        {
          question: 'What counts as large text for the 3:1 row?',
          answer: 'The table labels AA large text as 24px+, which matches 18pt regular text in WCAG 2.1. Bold text at 14pt (about 18.67px) also qualifies for the 3:1 threshold.',
        },
      ],
      relatedSlugs: ['color-converter', 'palette-generator', 'gradient-generator'],
    },
  },
};

export default editorial;
