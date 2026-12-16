import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Missing — Find Empty Cells per Column',
      description: 'Paste CSV rows to count empty cells per column with filled totals and missing percentages. Spot the gappiest column before filling or importing.',
    },
    marketing: {
      subtitle: 'Count blank cells in each CSV column with filled totals and missing percentages, then fix the gappiest field first.',
      howToHeading: 'Count missing values per column',
      howToSteps: [
        'Paste rows into Input text, or use Import file (optional) for a .csv, .tsv, or .txt file.',
        'Select CSV Missing to tally empty cells separately for every column.',
        'Read the Empty, Filled, and Missing % columns, starting with the highest percentage.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Per-column Empty and Filled counts',
          body: 'Tallies blank, quoted-empty, and whitespace-only cells per column and reports the total as empty cells across all rows.',
        },
        {
          icon: 'info',
          title: 'Missing percentages to one decimal',
          body: 'Shows each column share like 33.3% beside raw counts, so a short column with two gaps still ranks above a long clean one.',
        },
        {
          icon: 'grid',
          title: 'Placeholders stay counted as filled',
          body: 'Treats N/A, null, and dashes as real values, so only genuinely blank cells point at columns that need defaults.',
        },
      ],
      faqsHeading: 'CSV Missing questions',
      faqs: [
        {
          question: 'What exactly counts as a missing value?',
          answer: 'A fully blank cell, a quoted empty string, or a whitespace-only cell. Labels like N/A, null, or a dash count as filled values, not gaps.',
        },
        {
          question: 'How are short or ragged rows counted?',
          answer: 'A short row counts its absent trailing cells as empty for those columns, while cells past the header are ignored. Completely blank lines are dropped by the parser before counting.',
        },
        {
          question: 'The result has no copy button — how do I use it?',
          answer: 'Missing-value analysis renders a read-only table with no copy or download control. Note the worst column, then fill defaults in your spreadsheet or clean the file in CSV Cleaner.',
        },
        {
          question: 'How does this differ from CSV Analyzer?',
          answer: 'This tool focuses only on gaps per column with percentages. CSV Analyzer adds type detection, distinct counts, and numeric summaries like mean and median.',
        },
      ],
      relatedSlugs: ['csv-analyzer', 'csv-validator', 'csv-cleaner'],
    },
  },
};

export default editorial;
