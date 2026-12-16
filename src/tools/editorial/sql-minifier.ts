import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SQL Minifier — Collapse Queries to One Line',
      description:
        'Paste formatted SQL into SQL query, press Minify SQL, and copy a compact single-line string with comments stripped for pasting into code.',
    },
    marketing: {
      subtitle:
        'Paste a formatted query into SQL query and press Minify SQL to get a compact single-line string with comments removed.',
      howToHeading: 'Minify a formatted SQL query',
      howToSteps: [
        'Paste your formatted SQL into SQL query.',
        'Select Minify SQL to strip the comments and collapse the query to one line.',
        'Copy the compact string and check quoted text before running it.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Dash comments stripped out',
          body: 'Text from double dashes to the end of each line is removed. Block comments stay, so delete those by hand first.',
        },
        {
          icon: 'zap',
          title: 'Whitespace collapses to one line',
          body: 'Line breaks, indents, and extra spaces become single spaces. The result is one compact line ready to paste into code.',
        },
        {
          icon: 'file-text',
          title: 'Before-and-after length reported',
          body: 'The result states the length in characters before and after. Use it to confirm the query shrank as expected.',
        },
      ],
      faqsHeading: 'SQL Minifier questions',
      faqs: [
        {
          question: 'Does minifying change what my query returns?',
          answer:
            'No. Only comments and extra spacing are removed. Keywords, names, and values keep their order, so the logic is unchanged.',
        },
        {
          question: 'Why did text inside my quotes change?',
          answer:
            'Matching is literal text rather than a real parser. A double-dash sequence inside a quoted value counts as a comment start, and extra spaces inside quotes collapse too.',
        },
        {
          question: 'Do block comments get removed too?',
          answer:
            'No. Only double-dash comments are stripped. Anything wrapped in block comment markers passes through into the output.',
        },
        {
          question: 'How do I read the query again later?',
          answer:
            'Paste the compact string into SQL Formatter. It splits the major clauses back onto separate lines for review.',
        },
      ],
      relatedSlugs: ['sql-formatter', 'sql-in-clause', 'sql-insert-generator'],
    },
  },
};

export default editorial;
