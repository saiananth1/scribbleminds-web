import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Contrast Checker — WCAG AA & AAA Ratios',
      description: 'Check foreground and background color pairs for WCAG 2.1 AA and AAA contrast ratios, with pass-or-fail rows for text and components.',
    },
    marketing: {
      subtitle: 'Pick foreground and background colors to see the contrast ratio and whether the pair passes WCAG guidance for text and components.',
      howToHeading: 'Check a color pair for contrast',
      howToSteps: [
        'Set Foreground to the text or icon color, starting at #111827.',
        'Set Background to the surface behind it, starting at #ffffff.',
        'Select Contrast Checker and read the ratio with the pass-or-fail rows.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Five pass-or-fail rows in one table',
          body: 'Covers AA normal text at 4.5:1, AA large text at 3:1, AAA normal text at 7:1, AAA large text at 4.5:1, and non-text components at 3:1.',
        },
        {
          icon: 'check',
          title: 'Unrounded math behind rounded display',
          body: 'Compares the unrounded ratio against each threshold, so a displayed 4.50:1 near a boundary still reports its true pass or fail.',
        },
      ],
      faqsHeading: 'Contrast Checker questions',
      faqs: [
        {
          question: 'What does 17.74:1 mean for the starting pair?',
          answer: 'Dark navy #111827 on white #ffffff measures 17.74:1, so every row passes, including AAA normal text at 7:1. Higher ratios always mean stronger contrast.',
        },
        {
          question: 'Why do two identical colors fail every row?',
          answer: 'Any matching pair measures 1.00:1, which sits below the lowest 3:1 threshold, so each of the five rows reports Fail and no error appears.',
        },
        {
          question: 'Which row applies to my text?',
          answer: 'Use AA normal text at 4.5:1 for body copy. Text at 24px and larger can use the AA large text row at 3:1. Interface icons and borders use the non-text row at 3:1.',
        },
        {
          question: 'What counts as an invalid color?',
          answer: 'Values that are not 3 or 6 hex digits are refused with Enter a hex color like #2251ff. The two pickers only supply valid colors, so this message is a backstop.',
        },
      ],
      relatedSlugs: ['color-converter', 'palette-generator', 'text-shadow-generator'],
    },
  },
};

export default editorial;
