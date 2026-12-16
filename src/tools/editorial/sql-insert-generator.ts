import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SQL INSERT Generator — Rows to Batched INSERTs',
      description:
        'Turn JSON rows or pipe-separated lines into batched INSERT INTO statements with quoted text, NULLs, and chunked batches for big loads.',
    },
    marketing: {
      subtitle:
        'Paste rows as JSON or pipe-separated lines, name the table, and get batched INSERT statements with safe quoting ready to run.',
      howToHeading: 'Build batched INSERT statements from rows',
      howToSteps: [
        'Paste your rows as JSON into Input text, or switch Mode to pipe and use a header line with bar-separated rows.',
        'Set Table name, and lower Rows per statement from its 100 default to split long lists into several statements.',
        'Select SQL INSERT Generator and copy the finished INSERT INTO statements.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Two input shapes, one output',
          body: 'Mode accepts a JSON array or a header line followed by bar-separated rows. Columns come from the first record’s keys.',
        },
        {
          icon: 'file-text',
          title: 'Quoting handled per value',
          body: 'Text is single-quoted with doubled quotes, numbers stay bare, booleans become TRUE or FALSE, and missing values become NULL.',
        },
        {
          icon: 'layers',
          title: 'Big loads split into batches',
          body: 'Rows per statement groups rows into one INSERT per batch, so a long list arrives as several short statements instead of one giant write.',
        },
      ],
      faqsHeading: 'SQL INSERT Generator questions',
      faqs: [
        {
          question: 'Can I paste a single object instead of an array?',
          answer:
            'Yes. A lone object counts as one record, so you get a single-row INSERT that uses that object’s keys as the columns.',
        },
        {
          question: 'What if later rows have different keys than the first?',
          answer:
            'Columns come only from the first record. Extra keys elsewhere are skipped, and any missing value becomes NULL.',
        },
        {
          question: 'Why did my table name change?',
          answer:
            'Anything outside letters, numbers, and underscores is stripped, and an empty result falls back to records. Rename first if the cleaned name is not the table you meant.',
        },
        {
          question: 'How do I split a long list into several statements?',
          answer:
            'Lower Rows per statement so each batch becomes its own INSERT. The summary line reports how many records produced how many statements.',
        },
      ],
      relatedSlugs: ['sql-formatter', 'sql-minifier', 'sql-in-clause'],
    },
  },
};

export default editorial;
