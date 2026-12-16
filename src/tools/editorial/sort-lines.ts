import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Sort Lines A–Z, Z–A, by Length & Reverse',
      description: 'Sort pasted or imported .txt, .csv, and .log lines A–Z, Z–A, shortest first, or reversed, then copy the ordered list.',
    },
    marketing: {
      subtitle: 'Paste lines or import a text file, pick ascending, descending, length, or reverse order, and copy the sorted list.',
      howToHeading: 'Order lines your way',
      howToSteps: [
        'Paste lines into Lines to sort, or choose Import file (optional) for a .txt, .csv, or .log file.',
        'Pick A to Z, Z to A, Shortest to Longest, or Reverse current order under Sort order.',
        'Select Sort Lines and copy the ordered result.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Four orders in one control',
          body: 'Ascending and descending compare with locale rules, length orders shortest first, and reverse flips the current order untouched.',
        },
        {
          icon: 'info',
          title: 'Length ties break alphabetically',
          body: 'Lines of equal length fall back to locale comparison, so same-length entries still land in a stable order.',
        },
        {
          icon: 'file-text',
          title: 'Files import as text lines',
          body: 'Optional .txt, .csv, and .log imports load straight into the editor before sorting, with no spreadsheet parsing.',
        },
      ],
      faqsHeading: 'Sort Lines questions',
      faqs: [
        {
          question: 'Is A–Z sorting case-sensitive?',
          answer: 'Sorting uses locale comparison rather than byte order, so Apple and banana order naturally instead of all capitals first. Mixed scripts follow the same locale rules.',
        },
        {
          question: 'Where do blank lines go?',
          answer: 'Blank lines are empty strings and sort before visible text in A–Z order. Remove them first with Remove Empty Lines if they should not lead the list.',
        },
        {
          question: 'Why does Reverse show no count line?',
          answer: 'Only the asc, desc, and length orders report a Sorted N lines count. The reverse order returns the flipped text without a meta line.',
        },
        {
          question: 'Does sorting remove duplicates?',
          answer: 'No. Duplicates are preserved in their sorted positions. Use Remove Duplicate Lines when each entry should appear once.',
        },
      ],
      relatedSlugs: ['reverse-lines', 'unique-lines', 'shuffle-lines'],
    },
  },
};

export default editorial;
