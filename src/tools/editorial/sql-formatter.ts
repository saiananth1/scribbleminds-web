import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SQL Formatter — Break Clauses Onto Lines',
      description:
        'Paste compact single-line SQL into Raw SQL query, press Format SQL, and copy clause breaks with indented column lists for easier review.',
    },
    marketing: {
      subtitle:
        'Paste a single-line or messy query into Raw SQL query and press Format SQL to split major clauses onto their own lines.',
      howToHeading: 'Format a compact SQL query',
      howToSteps: [
        'Paste any single-line or messy query into Raw SQL query.',
        'Select Format SQL to split major clauses onto their own lines.',
        'Copy the formatted statement and check quoted text before running it.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Major clauses start new lines',
          body: 'SELECT, FROM, WHERE, JOIN variants, GROUP BY, ORDER BY, and the rest each move to a line of their own.',
        },
        {
          icon: 'file-text',
          title: 'Column lists stack with two-space indent',
          body: 'Commas outside the clause breaks split the list so each column continues on its own line indented by two spaces.',
        },
        {
          icon: 'pen',
          title: 'Keywords normalize to uppercase',
          body: 'Lowercase keywords come back uppercase in the output. Quoted text is not parsed, so check strings that contain keyword words.',
        },
      ],
      faqsHeading: 'SQL Formatter questions',
      faqs: [
        {
          question: 'Does the formatter validate my SQL?',
          answer:
            'No. It applies line breaks with text matching and never refuses input, so a typo or wrong table name passes through unchanged in structure.',
        },
        {
          question: 'Why did a word inside quotes move to a new line?',
          answer:
            'Keyword matching is literal text, not a real parser. A quoted value containing a word like WHERE is treated as a clause keyword.',
        },
        {
          question: 'What stays on one line?',
          answer:
            'Anything that is not a listed clause keyword or a comma keeps its spacing collapsed to single spaces on the current line.',
        },
      ],
      relatedSlugs: ['sql-minifier', 'sql-in-clause', 'sql-insert-generator'],
    },
  },
};

export default editorial;
