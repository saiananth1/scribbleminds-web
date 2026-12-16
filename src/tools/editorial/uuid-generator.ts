import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'UUID v4 & v7 Generator — Random & Time-Ordered',
      description: 'Generate 1 to 50 RFC UUID v4 random or UUID v7 timestamp-ordered identifiers in lowercase, uppercase, or 32-character compact hex format.',
    },
    marketing: {
      subtitle: 'Create batches of up to 50 random UUID v4 or millisecond-ordered UUID v7 identifiers formatted with or without hyphens.',
      howToHeading: 'Generate UUIDs in batches',
      howToSteps: [
        'Enter a batch size from 1 to 50 in How many and select Generate UUIDs.',
        'Choose UUID v4 (Random) or UUID v7 (Time-ordered) under UUID version.',
        'Pick a Format option, then select Copy output to copy one UUID per line.',
      ],
      features: [
        {
          icon: 'zap',
          title: 'UUID v4 vs. timestamped v7',
          body: 'Creates 122-bit random v4 IDs or v7 IDs prefixed with a 48-bit Unix millisecond timestamp for database index locality.',
        },
        {
          icon: 'sliders',
          title: 'Three ready-to-paste formats',
          body: 'Switch between lowercase hyphenated, uppercase hyphenated, and 32-character compact hex output without editing strings manually.',
        },
        {
          icon: 'layers',
          title: 'Up to 50 IDs per run',
          body: 'Clamps batch requests between 1 and 50 lines and outputs plain newline-delimited identifiers ready for SQL or JSON fixtures.',
        },
      ],
      faqsHeading: 'UUID Generator questions',
      faqs: [
        {
          question: 'When should I pick UUID v7 over UUID v4?',
          answer: 'Pick UUID v7 for primary keys in B-tree database indexes because its leading 48-bit millisecond timestamp keeps new inserts grouped near the end of the index. Pick UUID v4 when you want pure randomness with no creation-time metadata.',
        },
        {
          question: 'Are UUID v7 values strictly ordered within the same millisecond?',
          answer: 'No. Each UUID v7 encodes the current Unix millisecond in the first 12 hex characters and fills the remaining random bits independently. Multiple IDs generated during the same millisecond share the timestamp prefix without a monotonic counter.',
        },
        {
          question: 'What is the difference between Lowercase, Uppercase, and Compact formats?',
          answer: 'Lowercase and Uppercase output the standard 36-character 8-4-4-4-12 hyphenated form. Compact removes all four hyphens to produce a 32-character lowercase hex string for compact URLs or binary hex columns.',
        },
      ],
      relatedSlugs: ['nanoid-generator', 'random-string', 'secret-generator'],
    },
  },
};

export default editorial;
