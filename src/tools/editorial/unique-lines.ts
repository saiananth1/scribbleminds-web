import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Remove Duplicate Lines — Keep First & Order',
      description: 'Deduplicate multi-line lists or imported .txt, .csv, and .log files while keeping original order and optional case-insensitive matching.',
    },
    marketing: {
      subtitle: 'Strip repeated entries from logs, mailing lists, or CSV exports while preserving the first appearance of each line.',
      howToHeading: 'Deduplicate a multi-line list',
      howToSteps: [
        'Paste your list into Lines to deduplicate or load a .txt, .csv, or .log file via Import file (optional).',
        'Select Remove Duplicates, then toggle Case-insensitive comparison if capitalization should match.',
        'Check the removed count above the output and select Copy output.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Order and first occurrence preserved',
          body: 'Keeps your original sequence intact and retains the first matching line whenever duplicates appear later in the paste.',
        },
        {
          icon: 'check',
          title: 'Optional case-insensitive matching',
          body: 'Leave Case-insensitive comparison off for exact matches, or turn it on to merge capitalized variants using the first casing.',
        },
        {
          icon: 'upload',
          title: 'Import plain text, CSV, or logs',
          body: 'Load .txt, .csv, or .log files into Lines to deduplicate, then copy 100% of the deduplicated lines from Copy output.',
        },
      ],
      faqsHeading: 'Remove Duplicate Lines questions',
      faqs: [
        {
          question: 'Why were lines with trailing spaces not treated as duplicates?',
          answer: 'Remove Duplicate Lines compares exact characters on each line without trimming spaces or tabs first. A line like “Lisbon ” with a trailing space does not match “Lisbon”, so run Trim Whitespace or Remove Extra Spaces first if your list has stray spacing.',
        },
        {
          question: 'When Case-insensitive comparison is checked, which version survives?',
          answer: 'The first matching line in your input survives with its original capitalization. If “Lisbon” appears on line 1 and “lisbon” appears on line 4, the output keeps “Lisbon” in position 1.',
        },
        {
          question: 'What happens to multiple empty lines in the list?',
          answer: 'Empty lines are deduplicated just like text lines. The first blank line stays at its original spot, and any extra blank lines later in the paste are removed.',
        },
        {
          question: 'Does Copy output still copy every line if the preview stops early?',
          answer: 'Yes. The on-screen preview truncates after 600 lines or 120,000 characters to stay responsive, while Copy output places 100% of the unique lines onto your clipboard.',
        },
      ],
      relatedSlugs: ['sort-lines', 'line-counter', 'remove-empty-lines'],
    },
  },
};

export default editorial;
