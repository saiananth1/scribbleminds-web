import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'UUID Generator — Random v4 & Ordered v7 IDs',
      description: 'Generate up to 50 random UUID v4 or time-ordered UUID v7 values in lowercase, uppercase, or compact form for keys and test rows.',
    },
    marketing: {
      subtitle: 'Choose UUID v4 or v7, set how many values you need, and pick a letter case or compact format for pasting.',
      howToHeading: 'Generate UUIDs in batches',
      howToSteps: [
        'Choose UUID v4 (Random) or UUID v7 (Time-ordered) under UUID version.',
        'Set How many between 1 and 50, then pick a Format.',
        'Select Generate UUIDs and copy the lines you need.',
      ],
      features: [
        {
          icon: 'zap',
          title: 'Time-ordered v7 for sortable keys',
          body: 'UUID v7 embeds a timestamp so consecutive values sort in creation order, which keeps database indexes compact.',
        },
        {
          icon: 'copy',
          title: 'Compact form for tight fields',
          body: 'Compact strips the hyphens for 32-character values while lowercase and uppercase keep the hyphenated 36-character shape.',
        },
        {
          icon: 'sliders',
          title: 'Batches clamped to 1–50',
          body: 'Counts below 1 become 1 and counts above 50 become 50, so a mistyped quantity never floods the output.',
        },
      ],
      faqsHeading: 'UUID Generator questions',
      faqs: [
        {
          question: 'When should I pick v7 over v4?',
          answer: 'Pick v7 when new rows should sort by creation time, such as event logs or database primary keys. Pick v4 when you need an unpredictable random identifier, such as a public token.',
        },
        {
          question: 'Does Compact change the UUID value?',
          answer: 'No. Compact removes the four hyphens only, leaving the same 128 bits as 32 hexadecimal characters that convert back by reinserting hyphens.',
        },
        {
          question: 'What happens if I enter 0 or 200 for How many?',
          answer: 'The count clamps into the 1 to 50 range, so 0 behaves as 1 and 200 behaves as 50 without an error message.',
        },
      ],
      relatedSlugs: ['nanoid-generator', 'random-string', 'secret-generator'],
    },
  },
};

export default editorial;
