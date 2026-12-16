import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV Split Column — Split Text into 2–6 Parts',
      description: 'Split a CSV column into 2 to 6 numbered columns on whitespace and equal character width, preview the table, and copy the comma-separated output.',
    },
    marketing: {
      subtitle: 'Split one CSV column into 2 to 6 numbered columns by whitespace and chunk width, then copy the updated CSV.',
      howToHeading: 'Split a CSV column into numbered parts',
      howToSteps: [
        'Paste CSV or delimited rows with a header into Input text.',
        'Select CSV Split Column, then enter the exact Column name and set Parts from 2 to 6.',
        'Verify the numbered column headers in the preview and select Copy output.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Whitespace and width splitting',
          body: 'Breaks each cell on whitespace into chunks up to ceil(length / parts) characters without needing a delimiter option.',
        },
        {
          icon: 'layers',
          title: '2 to 6 numbered output columns',
          body: 'Replaces the target header in place with col_1 through col_N, padding short rows with blanks and dropping overflow chunks.',
        },
        {
          icon: 'info',
          title: 'Safe first-column fallback',
          body: 'Splits the first column automatically when Column name is blank or unmatched, and names the chosen column in the summary.',
        },
      ],
      faqsHeading: 'CSV Split Column questions',
      faqs: [
        {
          question: 'How does CSV Split Column decide where to split a value?',
          answer: 'There is no custom delimiter setting. Each cell splits on whitespace into non-whitespace chunks no longer than ceil(cell length / Parts), so Alice Smith splits cleanly into Alice and Smith across two columns.',
        },
        {
          question: 'What happens to long single words or hyphenated codes like a/b/c?',
          answer: 'Punctuation such as pipes, hyphens, and slashes is not treated as a separator, so strings without spaces split mid-token at equal character widths—for example ABCDEFGHIJ in 2 parts becomes ABCDE and FGHIJ.',
        },
        {
          question: 'What if a cell has more or fewer words than Parts?',
          answer: 'Extra chunks beyond Parts are dropped (New York City with Parts set to 2 keeps New and York). Cells with fewer chunks pad remaining columns with empty strings.',
        },
        {
          question: 'What values does Parts accept?',
          answer: 'Parts rounds to the nearest whole number and clamps between 2 and 6. Leaving Parts blank or entering 1 uses 2, while entering 9 uses 6.',
        },
      ],
      relatedSlugs: ['csv-merge-columns', 'csv-formatter', 'csv-sort-filter'],
    },
  },
};

export default editorial;
