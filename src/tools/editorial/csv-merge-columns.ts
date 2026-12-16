import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Merge Columns — Join Fields With Separator',
      description: 'Combine CSV columns into one with a custom separator and name. Empty cells still join, header order decides placement, and output stays comma-separated.',
    },
    marketing: {
      subtitle: 'Join chosen CSV columns into a single field with your separator, keeping the remaining columns in header order.',
      howToHeading: 'Merge CSV columns into one field',
      howToSteps: [
        'Paste rows with a header row into Input text.',
        'Select CSV Merge Columns, then set Columns (comma-separated), Separator, and Merged column name.',
        'Read the merged text, then select Copy output.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Header order decides the join',
          body: 'Picked columns merge left to right as they appear in the header, so typing last,first still yields Ada-Lovelace when first comes first.',
        },
        {
          icon: 'info',
          title: 'Empty cells still contribute separators',
          body: 'Blank picked cells are never skipped, so Grace with no middle name gains a double space that flags the gap.',
        },
        {
          icon: 'pen',
          title: 'Blank field picks the first two',
          body: 'Leaving Columns (comma-separated) empty merges the first two header columns; unknown or mismatched names are silently skipped.',
        },
      ],
      faqsHeading: 'CSV Merge Columns questions',
      faqs: [
        {
          question: 'Where does the merged column appear?',
          answer: 'Picked columns are removed and the merged field is appended at the end under Merged column name, which starts as combined. Unpicked columns keep their header order.',
        },
        {
          question: 'Does Keep original columns change the output?',
          answer: 'No. Picked columns are removed either way in this build, so the checkbox leaves text and counts byte-identical. Leave it checked or uncheck it freely.',
        },
        {
          question: 'Why do I see double spaces in merged names?',
          answer: 'Empty picked cells still join with separators, so Grace with an empty middle name and a space separator gains a double space. Fill the gap or accept the spacing before importing.',
        },
        {
          question: 'Is the match on column names case-sensitive?',
          answer: 'Yes. First does not match first, and unknown names are skipped silently. The counts line tells you how many columns actually merged.',
        },
      ],
      relatedSlugs: ['csv-split-column', 'csv-formatter', 'csv-to-json'],
    },
  },
};

export default editorial;
