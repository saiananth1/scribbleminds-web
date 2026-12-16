import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Cleaner — Trim Spaces & Remove Duplicates',
      description: 'Paste messy CSV or TSV rows to trim cell spacing, collapse inner gaps, and drop exact duplicate rows. Download the cleaned comma-separated file.',
    },
    marketing: {
      subtitle: 'Paste untidy CSV rows to normalize spacing, remove exact repeats, and download a clean comma-separated file.',
      howToHeading: 'Clean and deduplicate CSV rows',
      howToSteps: [
        'Paste messy rows into CSV input, or choose Import CSV (optional) for a .csv, .tsv, or .txt file.',
        'Leave Remove duplicate rows switched on, then select Clean CSV.',
        'Read the counts line, then copy the result or download cleaned.csv.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Spacing normalized in every cell',
          body: 'Trims each cell edge and collapses inner runs of spaces or tabs to one, so padded variants match before comparison.',
        },
        {
          icon: 'copy',
          title: 'Case-sensitive repeat removal',
          body: 'Compares full rows after cleaning and keeps the first copy; Alice and alice stay separate because case matters.',
        },
        {
          icon: 'download',
          title: 'Counts line plus cleaned.csv',
          body: 'Reports kept and removed rows like Kept 4 clean row(s), and exports cleaned.csv byte-identical to the shown text.',
        },
      ],
      faqsHeading: 'CSV Cleaner questions',
      faqs: [
        {
          question: 'Does the cleaner delete my blank lines?',
          answer: 'Blank lines and comma-only lines are dropped during parsing, then the counts line reports only the rows that remain. A line break inside a quoted cell becomes a single space instead of splitting the row.',
        },
        {
          question: 'Why do Alice Smith and alice smith both survive?',
          answer: 'Duplicate comparison is case-sensitive and runs after spacing cleanup, so rows that differ only by letter case are kept as separate records.',
        },
        {
          question: 'What happens to semicolon-separated input?',
          answer: 'The delimiter is detected from the first line, so semicolon or tab input cleans the same way while the output is always comma-separated CSV with quoting preserved.',
        },
        {
          question: 'Do codes like 007 keep their leading zeros?',
          answer: 'Yes. Every cell stays text throughout with no numeric parsing, so 007, 1.0, and dates pass through unchanged.',
        },
      ],
      relatedSlugs: ['csv-validator', 'csv-formatter', 'csv-analyzer'],
    },
  },
};

export default editorial;
