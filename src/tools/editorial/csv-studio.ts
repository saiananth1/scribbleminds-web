import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Studio — Trim Cell Edges & Deduplicate',
      description: 'Trim leading and trailing spaces from CSV cells, keep internal spacing intact, remove exact duplicate rows, and download cleaned.csv.',
    },
    marketing: {
      subtitle: 'Trim outer cell whitespace without altering internal spacing, drop exact duplicate rows, and export clean comma CSV.',
      howToHeading: 'Trim and deduplicate CSV in CSV Studio',
      howToSteps: [
        'Paste rows into Input text or choose Import file (optional) for a .csv, .tsv, or .txt file.',
        'Select CSV Studio to trim cell edges and remove exact repeat rows (file import runs immediately).',
        'Check the Studio clean row counts and table preview, then select Copy output or Download.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Outer trim, inner spaces kept',
          body: 'Strips spaces and a leading BOM from cell edges while keeping double spaces and line breaks inside values unchanged.',
        },
        {
          icon: 'check',
          title: 'Always-on exact deduplication',
          body: 'Compares trimmed rows case-sensitively across every column and keeps only the first occurrence in original order.',
        },
        {
          icon: 'eye',
          title: 'Dual table and CSV preview',
          body: 'Displays the first 50 rows as a table alongside formatted comma CSV text, with full Copy output and cleaned.csv download.',
        },
      ],
      faqsHeading: 'CSV Studio questions',
      faqs: [
        {
          question: 'How is CSV Studio different from CSV Cleaner?',
          answer: 'CSV Studio trims only the edges of each cell and always deduplicates, preserving intentional double spaces or multi-line notes inside quotes. CSV Cleaner collapses internal whitespace runs to single spaces and lets you toggle duplicate removal off.',
        },
        {
          question: 'Why did two rows with the same name not deduplicate?',
          answer: 'Matching checks every column in the row and is case-sensitive. Ana Ruiz and ana Ruiz stay separate, and rows differing in city, score, or internal spacing also remain distinct.',
        },
        {
          question: 'Are repeated header lines or blank rows removed?',
          answer: 'Yes. Blank and delimiter-only rows are dropped during parsing, and any later line matching an earlier row (including the header) is removed as a duplicate.',
        },
        {
          question: 'Why does the preview table stop at 50 rows?',
          answer: 'The table view renders the first 50 rows and the text box shortens after 600 lines or 120,000 characters to stay fast, while Copy output and Download cleaned.csv always export all rows.',
        },
      ],
      relatedSlugs: ['csv-cleaner', 'csv-sort-filter', 'csv-formatter'],
    },
  },
};

export default editorial;
