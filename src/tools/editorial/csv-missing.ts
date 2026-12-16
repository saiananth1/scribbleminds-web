import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Missing Values — Empty Cells per Column',
      description: 'Count empty, whitespace-only, and missing trailing cells in every CSV column. See Filled counts and Missing % percentages at a glance.',
    },
    marketing: {
      subtitle: 'Audit every CSV column for blank cells, whitespace-only entries, and missing trailing fields with exact counts and percentages.',
      howToHeading: 'Audit empty CSV cells by column',
      howToSteps: [
        'Paste rows into Input text or choose Import file (optional) for a .csv, .tsv, or .txt file.',
        'Select CSV Missing to scan every data row against the header (file import runs immediately).',
        'Use the Empty, Filled, and Missing % columns to spot incomplete fields.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Blank and space-only detection',
          body: 'Counts unquoted gaps, quoted empty strings "", whitespace-only cells, and missing cells on short rows as Empty.',
        },
        {
          icon: 'grid',
          title: 'Per-column completeness table',
          body: 'Shows Empty, Filled, and one-decimal Missing % for each column plus the total gap count across data rows.',
        },
        {
          icon: 'info',
          title: 'Sentinel labels stay Filled',
          body: 'Treats text placeholders like N/A, null, NaN, and dashes as Filled so you can spot true empty cells clearly.',
        },
      ],
      faqsHeading: 'CSV Missing questions',
      faqs: [
        {
          question: 'Why do N/A and null count as Filled instead of Empty?',
          answer: 'CSV Missing marks only blank strings, whitespace-only cells, and missing trailing fields on short rows as Empty. Text placeholders such as N/A, null, NaN, or 0 contain characters, so they count as Filled.',
        },
        {
          question: 'Why was a completely blank row not included in the row count?',
          answer: 'The parser drops completely empty rows and delimiter-only lines such as ,, before auditing columns, so only rows containing at least one value are counted.',
        },
        {
          question: 'What happens on short rows with fewer cells than the header?',
          answer: 'Missing trailing positions count as Empty for those columns. If short rows mean shifted fields rather than missing data, run CSV Validator to check row widths first.',
        },
        {
          question: 'Why does Missing % show an em dash on header-only input?',
          answer: 'With zero data rows, percentages cannot divide by row count, so Missing % displays — while Empty and Filled both read 0.',
        },
      ],
      relatedSlugs: ['csv-analyzer', 'csv-validator', 'csv-sort-filter'],
    },
  },
};

export default editorial;
