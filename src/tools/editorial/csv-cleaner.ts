import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Cleaner — Trim Spaces & Deduplicate Rows',
      description: 'Trim cell edges, collapse repeated internal whitespace, drop blank rows, and remove exact duplicate CSV records. Download cleaned.csv locally.',
    },
    marketing: {
      subtitle: 'Strip extra whitespace, drop blank lines, and remove exact duplicate rows before importing or sharing a CSV.',
      howToHeading: 'Clean whitespace and remove duplicates',
      howToSteps: [
        'Paste rows into CSV input or choose Import CSV (optional) to load a .csv, .tsv, or .txt file.',
        'Keep Remove duplicate rows checked to drop exact repeats, or uncheck it to preserve every record.',
        'Select Clean CSV, verify the kept and removed counts, then select Copy output or Download.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Edge and inner space cleanup',
          body: 'Trims leading and trailing spaces and collapses repeated spaces or line breaks inside cells to a single space.',
        },
        {
          icon: 'check',
          title: 'Exact post-clean deduplication',
          body: 'Matches rows case-sensitively after spacing cleanup, keeping the first occurrence and dropping repeated rows or headers.',
        },
        {
          icon: 'download',
          title: 'Standard comma CSV export',
          body: 'Converts auto-detected tab, semicolon, or pipe input into quoted comma-separated text and offers cleaned.csv for download.',
        },
      ],
      faqsHeading: 'CSV Cleaner questions',
      faqs: [
        {
          question: 'What is the difference between CSV Cleaner and CSV Studio?',
          answer: 'CSV Cleaner collapses multiple internal spaces and line breaks inside a cell to one space and lets you toggle Remove duplicate rows on or off. CSV Studio trims only cell edges, keeps internal spacing untouched, and always deduplicates.',
        },
        {
          question: 'Are case differences like Alice and alice treated as duplicates?',
          answer: 'No. Row matching is case-sensitive, so Alice and alice stay separate rows. Two rows that only differed by extra spaces become identical after cleanup and then deduplicate.',
        },
        {
          question: 'Does CSV Cleaner keep leading zeros and ragged rows?',
          answer: 'Yes. Cells stay raw text, so codes such as 00123 and decimals like 1.0 are never reformatted. Rows with fewer or more cells than the header keep their own cell count unless an exact match repeats.',
        },
        {
          question: 'Why did my semicolon file turn into comma-separated output?',
          answer: 'The cleaner detects the delimiter on line one and always writes RFC-4180 comma-separated output. If you need semicolons or pipes in the exported file, switch the separator afterward in CSV Formatter.',
        },
      ],
      relatedSlugs: ['csv-studio', 'csv-formatter', 'csv-validator'],
    },
  },
};

export default editorial;
