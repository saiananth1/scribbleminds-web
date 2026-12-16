import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Validator — Check Row Widths & Headers',
      description: 'Check CSV and TSV files for ragged rows, duplicate headers, and empty cells. Auto-detect delimiters and inspect row counts before importing.',
    },
    marketing: {
      subtitle: 'Verify that every CSV row matches your header width and catch duplicate column names before an import fails.',
      howToHeading: 'Validate CSV structure and headers',
      howToSteps: [
        'Paste rows into Input text or choose Import file (optional) for a .csv, .tsv, or .txt file.',
        'Select CSV Validator to scan headers and row lengths (file import runs automatically).',
        'Read the five-row Check summary to spot duplicate headers or ragged row numbers.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Case-insensitive header checks',
          body: 'Flags repeated column names such as Name and name after trimming surrounding spaces, and renames empty headers to column1.',
        },
        {
          icon: 'grid',
          title: 'Ragged row number reporting',
          body: 'Compares every non-blank data row against the header count and reports each mismatched row with expected versus actual cells.',
        },
        {
          icon: 'info',
          title: 'Separates blanks from errors',
          body: 'Counts empty cells inside rectangular rows separately so valid sparse data never obscures real structural mismatches.',
        },
      ],
      faqsHeading: 'CSV Validator questions',
      faqs: [
        {
          question: 'Why does an empty cell not trigger a validation problem?',
          answer: 'An empty cell such as a,,c still has three columns, so it adds to Empty cells rather than Problems. Only missing or extra delimiters that change the cell count on a row are flagged.',
        },
        {
          question: 'Why do reported row numbers skip blank lines?',
          answer: 'The parser drops completely empty rows and whitespace-only rows before checking row lengths. Row numbers in Problems therefore count non-empty lines starting at Row 2.',
        },
        {
          question: 'What happens if my CSV uses semicolons, tabs, or pipes?',
          answer: 'The validator picks the most frequent separator among comma, tab, semicolon, and pipe on the first line. If a quoted comma on line one skews detection, format or convert the delimiter first.',
        },
        {
          question: 'Does CSV Validator check data types or duplicate data rows?',
          answer: 'No. It checks header uniqueness and row widths only. Use CSV Analyzer to inspect column types or CSV Cleaner to remove duplicate data rows.',
        },
      ],
      relatedSlugs: ['csv-missing', 'csv-cleaner', 'csv-analyzer'],
    },
  },
};

export default editorial;
