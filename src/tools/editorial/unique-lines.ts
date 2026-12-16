import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Remove Duplicate Lines — Keep First Occurrence',
      description: 'Deduplicate pasted lists and log lines while preserving original order. Toggle case-insensitive matching and copy the unique rows.',
    },
    marketing: {
      subtitle: 'Paste a list with repeated rows and keep only the first occurrence of each line, in its original order.',
      howToHeading: 'Deduplicate a pasted list',
      howToSteps: [
        'Paste repeated rows into Lines to deduplicate, or choose Import file (optional) for a .txt, .csv, or .log file.',
        'Tick Case-insensitive comparison when APPLE and apple should count as the same line.',
        'Select Remove Duplicates, read the Kept unique lines summary, then copy the output.',
      ],
      features: [
        {
          icon: 'check',
          title: 'First occurrence wins, order preserved',
          body: 'Keeps the first copy of each repeated row and drops later copies, so ranked lists stay in their original sequence.',
        },
        {
          icon: 'sliders',
          title: 'Optional case-insensitive matching',
          body: 'Leave the checkbox off for exact matches, or tick it so lines differing only in capitalisation collapse into one entry.',
        },
      ],
      faqsHeading: 'Remove Duplicate Lines questions',
      faqs: [
        {
          question: 'Do blank lines count as duplicates?',
          answer: 'Yes. Every line break creates an entry, including empty ones, so consecutive blank rows collapse into a single blank line. A row holding spaces is distinct from a truly empty row unless you trim edges first.',
        },
        {
          question: 'What changes when I tick Case-insensitive comparison?',
          answer: 'Lines are compared in lowercase, so Lisbon and LISBON collapse into one row. The surviving row keeps the capitalisation of its first occurrence.',
        },
        {
          question: 'Does the tool sort my list?',
          answer: 'No. Output preserves the order of first appearance exactly, including where blanks land. Sort the cleaned output afterwards when you also need alphabetical order.',
        },
      ],
      relatedSlugs: ['sort-lines', 'remove-empty-lines', 'line-counter'],
    },
  },
};

export default editorial;
