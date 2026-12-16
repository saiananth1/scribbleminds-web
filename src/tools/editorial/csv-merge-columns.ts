import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Merge Columns — Join Fields with Separator',
      description: 'Combine two or more CSV columns into a single named column using any separator. Quote commas automatically and copy the merged CSV output.',
    },
    marketing: {
      subtitle: 'Join two or more CSV columns into one named column with any separator, then copy the formatted table.',
      howToHeading: 'Merge CSV columns into one field',
      howToSteps: [
        'Paste CSV or delimited rows with a header into Input text.',
        'Select CSV Merge Columns, then enter Columns (comma-separated), Separator, and Merged column name.',
        'Check the merged preview table and text, then select Copy output.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Custom separator and column name',
          body: 'Joins selected headers with a space, hyphen, pipe, or comma, and outputs the result under your Merged column name.',
        },
        {
          icon: 'sliders',
          title: 'Header-order column matching',
          body: 'Defaults to the first two columns when Columns is blank, and joins picked fields in their CSV header order.',
        },
        {
          icon: 'check',
          title: 'Automatic RFC-4180 quoting',
          body: 'Wraps merged values in double quotes whenever the combined text or separator introduces a comma or line break.',
        },
      ],
      faqsHeading: 'CSV Merge Columns questions',
      faqs: [
        {
          question: 'Why did typing last,first still join as first then last?',
          answer: 'Columns are matched against the header left to right and joined in their original header order, regardless of the order typed into Columns (comma-separated). Leave Columns blank to merge the first two headers automatically.',
        },
        {
          question: 'Why does an empty middle cell leave a double space?',
          answer: 'Every selected cell participates in the join even when empty, so joining Grace, blank, and Hopper with a single space gives Grace  Hopper. Paste the output into CSV Cleaner afterward if you want extra inner spaces collapsed.',
        },
        {
          question: 'What happens if a column name does not match or has a typo?',
          answer: 'Header matching is case-sensitive against trimmed column names. Unmatched names are ignored; if zero columns match (or if Columns holds only spaces), the merged column appends with empty values.',
        },
        {
          question: 'Why is there no Download button after merging?',
          answer: 'CSV Merge Columns shows the first 50 rows as a table and outputs full comma-separated text for Copy output without creating a file download. Paste the copied CSV into CSV Cleaner or CSV Formatter if you want a file download.',
        },
      ],
      relatedSlugs: ['csv-split-column', 'csv-cleaner', 'csv-sort-filter'],
    },
  },
};

export default editorial;
