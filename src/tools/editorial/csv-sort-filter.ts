import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Sort & Filter — Order Rows, Keep Matches',
      description: 'Sort CSV rows by any column ascending or descending and keep only matching rows. Headers stay fixed while text filters match anywhere, ignoring case.',
    },
    marketing: {
      subtitle: 'Order CSV rows by a chosen column and filter to matching rows, with headers pinned and numeric columns sorted by value.',
      howToHeading: 'Sort CSV rows and filter matches',
      howToSteps: [
        'Paste rows with a header into Input text.',
        'Select CSV Sort Filter, then set Sort by column, Direction, and Filter text contains.',
        'Select CSV Sort Filter again, then copy the filtered result with Copy output.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Numeric sort when values qualify',
          body: 'Sorts by value when every non-empty cell in the column is numeric, and falls back to text order when any label appears.',
        },
        {
          icon: 'search',
          title: 'Case-insensitive match anywhere',
          body: 'Filter text contains matches any part of the joined row without regard to case, so berlin finds Berlin in any column.',
        },
        {
          icon: 'info',
          title: 'Header pinned, fallback to first',
          body: 'The header row never sorts or filters away, and a blank or unknown Sort by column quietly uses the first column.',
        },
      ],
      faqsHeading: 'CSV Sort Filter questions',
      faqs: [
        {
          question: 'Why do 9, 10, and 100 sort correctly here?',
          answer: 'When every non-empty cell in the sort column is numeric, rows compare by value, so 9 comes before 10 and 100. Add one text label anywhere in that column and the whole column falls back to text order.',
        },
        {
          question: 'Does the filter look at one column or the whole row?',
          answer: 'The whole row. Filter text is matched case-insensitively against all cells joined with single spaces, so leading spaces in the filter are not trimmed before matching.',
        },
        {
          question: 'What if my sort column name is slightly off?',
          answer: 'Blank, unknown, case-mismatched, or space-padded names all fall back to the first column. The status line names the column actually used.',
        },
        {
          question: 'What if nothing matches the filter?',
          answer: 'The header is never filtered away, so the output is the single header line and the counts line reports 0 row(s) for that filter.',
        },
      ],
      relatedSlugs: ['csv-analyzer', 'csv-validator', 'csv-missing'],
    },
  },
};

export default editorial;
