import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV to SQL INSERT — Safe Quotes & NULLs',
      description: 'Convert CSV or TSV rows into SQL INSERT statements. Escape single quotes, map empty cells to NULL, sanitize identifiers, and download .sql files.',
    },
    marketing: {
      subtitle: 'Turn a spreadsheet CSV into escaped SQL INSERT statements with NULLs for empty cells and a downloadable .sql script.',
      howToHeading: 'Generate SQL INSERT statements from CSV',
      howToSteps: [
        'Paste rows with a header into CSV input or use Import CSV (optional).',
        'Select Generate SQL, then set Target table name (starts at records).',
        'Review the INSERT statements and select Copy output or Download.',
      ],
      features: [
        {
          icon: 'shield',
          title: 'Escaped quotes and NULL cells',
          body: 'Doubles apostrophes inside text values and converts empty or missing trailing cells into unquoted SQL NULL literals.',
        },
        {
          icon: 'sliders',
          title: 'Identifier cleanup for SQL',
          body: 'Replaces non-alphanumeric characters in Target table name and column headers with underscores and names blank headers col_1.',
        },
        {
          icon: 'download',
          title: 'Ready-to-run .sql script download',
          body: 'Generates one INSERT statement per row and exports <tableName>.sql alongside Copy output for pasting into database clients.',
        },
      ],
      faqsHeading: 'CSV to SQL INSERT questions',
      faqs: [
        {
          question: 'Why are numbers quoted like \'98\' in the INSERT statements?',
          answer: 'Every non-empty CSV cell stays text during conversion, so IDs like 00123 do not lose leading zeros. Most SQL engines cast quoted numerals into numeric columns, or you can remove quotes where strict typing is required.',
        },
        {
          question: 'What happens to apostrophes and empty CSV cells?',
          answer: 'Single quotes inside a cell are doubled (O\'Connor becomes \'O\'\'Connor\'), and empty cells or missing trailing values on short rows become SQL NULL.',
        },
        {
          question: 'How are spaces or hyphens in headers handled?',
          answer: 'Any character outside A–Z, 0–9, and underscore in Target table name or column headers becomes an underscore. Blank headers become col_1, col_2, and so on, while duplicate column names keep only the last value.',
        },
        {
          question: 'Why does header-only CSV return an error?',
          answer: 'The generator requires a header row and at least one data row to emit INSERT statements; empty inputs or headers followed only by blank rows show an error message instead.',
        },
      ],
      relatedSlugs: ['json-to-sql', 'csv-to-json', 'csv-validator'],
    },
  },
};

export default editorial;
