import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Analyzer — Column Types & Statistics',
      description: 'Paste CSV rows to profile every column: text-or-number types, filled and missing counts, distinct values, minimum, maximum, mean, and median.',
    },
    marketing: {
      subtitle: 'Profile pasted CSV columns with type detection, fill counts, distinct values, and numeric summaries in one table.',
      howToHeading: 'Profile CSV columns and statistics',
      howToSteps: [
        'Paste rows into Input text, or use Import file (optional) for a .csv, .tsv, or .txt file.',
        'Select CSV Analyzer to scan every column for type, fill, and distinct values.',
        'Read the table columns Type, Filled, Missing, Min, Max, Mean, and Median.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Number detection above 80 percent',
          body: 'Marks a column number when over four-fifths of filled cells parse as numeric; mixed columns stay text so labels never skew averages.',
        },
        {
          icon: 'search',
          title: 'Fill, gaps, and distinct counts',
          body: 'Reports Filled, Missing, and Distinct per column, so skipped cells like blanks stand apart from placeholders such as N/A.',
        },
        {
          icon: 'info',
          title: 'Min, max, mean, and median',
          body: 'Summarizes numeric columns with minimum, maximum, and mean plus median to two decimals; text columns show dashes instead.',
        },
      ],
      faqsHeading: 'CSV Analyzer questions',
      faqs: [
        {
          question: 'Why is my mostly-numeric column typed as text?',
          answer: 'A column counts as number only when more than 80 percent of its filled cells parse as numeric. Four numbers beside one label make it text; clean or move the label to flip the type.',
        },
        {
          question: 'Do N/A or dash placeholders count as missing?',
          answer: 'No. Only empty or whitespace-only cells count as Missing, so sentinels like N/A, null, or a dash inflate Filled and Distinct instead. Replace them with blanks before analysis when they mean unknown.',
        },
        {
          question: 'How are mean and median rounded?',
          answer: 'Both display with exactly two decimals. The table below shows a mean of 91.50 and a median of 91.50 for scores 98 and 85 with one gap.',
        },
        {
          question: 'Can I copy the analysis table?',
          answer: 'The analyzer renders a read-only results table with no copy or download control. Note the Filled and Missing counts, then continue in CSV Missing or CSV Cleaner.',
        },
      ],
      relatedSlugs: ['csv-missing', 'csv-validator', 'csv-chart'],
    },
  },
};

export default editorial;
