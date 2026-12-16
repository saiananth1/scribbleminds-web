import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Reading Time Estimator — Minutes at Any WPM',
      description: 'Paste an article or talk script, set reading speed between 60 and 500 WPM, and read the minute-and-second duration estimate.',
    },
    marketing: {
      subtitle: 'Paste an article or script to see its word count and how many minutes and seconds it takes at your pace.',
      howToHeading: 'Estimate reading or speaking time',
      howToSteps: [
        'Paste your draft into Article or script.',
        'Set Reading speed (WPM); keep the 220 default for silent reading or lower it for narration.',
        'Select Estimate Time and read Words with Estimated Duration in minutes and seconds.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Adjustable 60–500 WPM pace',
          body: 'Set any pace from 60 to 500 WPM in steps of 10. Blank entries fall back to 220, and values below 60 count as 60.',
        },
        {
          icon: 'file-text',
          title: 'Word count with minute-second duration',
          body: 'Reads Words beside Estimated Duration in minutes and seconds, so a 1,100-word draft at 220 WPM shows 5m 0s.',
        },
      ],
      faqsHeading: 'Reading Time Estimator questions',
      faqs: [
        {
          question: 'Should I use a different WPM for speaking?',
          answer: 'Yes. Keep 220 for silent reading and drop to roughly 130–160 for a talk script, since narration runs slower. The duration row recomputes from whatever WPM you set.',
        },
        {
          question: 'How are hyphenated words counted?',
          answer: 'Words split at whitespace only, so well-known counts once while well known counts twice. A dash padded with spaces on both sides counts as its own token.',
        },
        {
          question: 'Why does a ten-word note show a one-minute headline?',
          answer: 'The headline estimate rounds up to whole minutes with a one-minute floor, while Estimated Duration shows exact seconds such as 0m 3s. Treat the headline as a planning buffer.',
        },
      ],
      relatedSlugs: ['word-count', 'text-analyzer', 'sentence-counter'],
    },
  },
};

export default editorial;
