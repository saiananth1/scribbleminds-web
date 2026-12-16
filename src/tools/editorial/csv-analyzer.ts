import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Analyzer — Column Types, Mean & Median',
      description: 'Profile CSV columns in seconds: detect number vs. text columns, count filled, missing, and distinct values, and compute min, max, mean, and median.',
    },
    marketing: {
      subtitle: 'Inspect every CSV column for data type, missing values, distinct counts, and summary statistics in one table.',
      howToHeading: 'Profile columns in a CSV dataset',
      howToSteps: [
        'Paste rows into Input text or choose Import file (optional) for a .csv, .tsv, or .txt file.',
        'Select CSV Analyzer to scan headers and classify every column (file import runs immediately).',
        'Compare Type, Filled, Missing, Distinct, Mean, and Median across the column table.',
      ],
      features: [
        {
          icon: 'sliders',
          title: '80% numeric column threshold',
          body: 'Classifies a column as number when more than 80% of non-empty cells parse as finite numbers; otherwise marks it text.',
        },
        {
          icon: 'grid',
          title: 'Nine-metric column profile',
          body: 'Reports Type, Filled, Missing, Distinct, Min, Max, Mean, and Median for every header column in a single table.',
        },
        {
          icon: 'info',
          title: 'Distinguishes blanks from text',
          body: 'Counts whitespace-only cells as Missing while treating N/A, null, and dashes as filled text values that affect type detection.',
        },
      ],
      faqsHeading: 'CSV Analyzer questions',
      faqs: [
        {
          question: 'Why did a numeric column get classified as text?',
          answer: 'A column is labeled number only when strictly more than 80% of its non-empty cells are finite numbers. Exactly 4 numeric values out of 5 (80%) or text placeholders like N/A and null keep the column as text with dashes for Min, Max, Mean, and Median.',
        },
        {
          question: 'Are empty cells counted in Distinct?',
          answer: 'Yes. Distinct counts unique trimmed values including empty strings, so a column holding 98, 85, 90, and one blank cell reports 4 distinct values.',
        },
        {
          question: 'How is Median calculated for an even number of values?',
          answer: 'Sorted numeric values use linear interpolation between the two middle entries, and both Mean and Median are formatted to two decimal places.',
        },
        {
          question: 'Why do dates and leading-zero IDs affect statistics?',
          answer: 'Dates like 2026-01-15 parse as text, while digit codes like 00123 parse as 123 inside numeric columns. Use CSV Missing to inspect blank percentages or CSV Sort Filter to isolate non-numeric rows.',
        },
      ],
      relatedSlugs: ['csv-missing', 'csv-sort-filter', 'csv-validator'],
    },
  },
};

export default editorial;
