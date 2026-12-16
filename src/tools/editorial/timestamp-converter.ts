import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Unix Timestamp Converter — Epoch to Date',
      description:
        'Turn epoch seconds or milliseconds into readable dates, or paste an ISO date to get both Unix forms plus UTC and local strings.',
    },
    marketing: {
      subtitle:
        'Paste epoch seconds, milliseconds, or a date string and read back every common form at once.',
      howToHeading: 'Convert a timestamp in seconds',
      howToSteps: [
        'Type or paste a value into Unix seconds/ms or ISO date (blank = now); leave it empty to use the current moment.',
        'Select Convert Timestamp to build the result table.',
        'Copy the Unix seconds, Unix milliseconds, ISO 8601, UTC, or local row you need.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Seconds or milliseconds detected',
          body: 'Plain digits are sorted by size, so short values convert as seconds and long ones as milliseconds without a toggle.',
        },
        {
          icon: 'globe',
          title: 'Every readable form at once',
          body: 'Each run returns Unix seconds, milliseconds, ISO 8601, UTC, and local strings together for logs and code.',
        },
      ],
      faqsHeading: 'Timestamp converter questions',
      faqs: [
        {
          question: 'What happens if I leave the field blank?',
          answer:
            'The tool uses the current moment. The table shows its Unix seconds, milliseconds, ISO form, and local string together.',
        },
        {
          question: 'How does it tell seconds from milliseconds?',
          answer:
            'Shorter plain numbers convert as seconds and longer ones as milliseconds. Current dates need no extra setting, so you can paste API values as-is.',
        },
        {
          question: 'Can I paste a readable date instead of a number?',
          answer:
            'Yes. Anything that is not plain digits is read as a date, and the same table comes back with both Unix forms.',
        },
        {
          question: 'Why do the UTC and local rows differ?',
          answer:
            'The UTC rows stay fixed worldwide while the local row follows the clock on your device. The same moment reads differently across time zones.',
        },
      ],
      relatedSlugs: ['cron-helper', 'jwt-decoder', 'number-base-converter'],
    },
  },
};

export default editorial;
