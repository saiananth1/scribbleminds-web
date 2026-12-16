import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Sort & Filter — Order & Search Rows',
      description: 'Sort CSV rows ascending or descending by any column with automatic numeric detection and case-insensitive substring filtering. Copy filtered CSV output.',
    },
    marketing: {
      subtitle: 'Sort CSV records numerically or alphabetically by any column while filtering rows with a case-insensitive search.',
      howToHeading: 'Sort and filter CSV rows by column',
      howToSteps: [
        'Paste CSV or delimited rows with a header into Input text.',
        'Select CSV Sort Filter, then set Sort by column, Direction, and optional Filter text contains.',
        'Review the sorted preview table and summary count, then select Copy output.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Automatic numeric vs. text sort',
          body: 'Sorts numbers by value (so 9 comes before 10) whenever every non-empty cell in the chosen column is numeric.',
        },
        {
          icon: 'search',
          title: 'Whole-row case-insensitive filter',
          body: 'Matches Filter text contains anywhere across a row while keeping the header row pinned at the top.',
        },
        {
          icon: 'info',
          title: 'Header preservation and fallback',
          body: 'Defaults to the first column if Sort by column is blank or unmatched and keeps ties in their original input order.',
        },
      ],
      faqsHeading: 'CSV Sort Filter questions',
      faqs: [
        {
          question: 'Why did a number column sort alphabetically (100 before 20)?',
          answer: 'Numeric sorting activates only when every non-empty cell in that column across the entire CSV is a finite number—even rows excluded by your filter. A single text label such as N/A, a date, or a unit suffix switches that column to alphabetical sorting.',
        },
        {
          question: 'How does Filter text contains match rows?',
          answer: 'It looks for your substring anywhere inside the row’s cells joined by single spaces, ignoring uppercase and lowercase. Leading or trailing spaces typed into Filter text contains are preserved rather than trimmed.',
        },
        {
          question: 'How are blank cells ordered when sorting numerically?',
          answer: 'In numeric columns, blank cells evaluate to 0, so negative values sort before empty cells and positive values sort after them in ascending order.',
        },
        {
          question: 'Why did the header row stay put or appear alone after filtering?',
          answer: 'The first row is always treated as the header and stays pinned at row 1, excluded from both sorting and filtering. When no data rows match your filter text, only the header row is returned.',
        },
      ],
      relatedSlugs: ['csv-analyzer', 'csv-cleaner', 'csv-missing'],
    },
  },
};

export default editorial;
