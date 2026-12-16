import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SQL IN Clause — Values to Quoted List',
      description:
        'Paste IDs or names into Input text, press SQL IN Clause Generator, and copy an IN (...) list with smart quoting for numbers and text.',
    },
    marketing: {
      subtitle:
        'Paste a column of IDs or names into Input text and get a ready-to-paste IN (...) list with quoting handled.',
      howToHeading: 'Build an IN list from pasted values',
      howToSteps: [
        'Paste one value per row, or comma-separated, into Input text.',
        'Leave Quote text values ticked for words, or untick it when every value is numeric.',
        'Select SQL IN Clause Generator, read the value count, then copy the IN (...) output.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Numbers stay bare, text gets quotes',
          body: 'Values that parse as numbers pass through unquoted. Everything else gains single quotes with embedded quotes doubled.',
        },
        {
          icon: 'scissors',
          title: 'Commas, line breaks, and blanks handled',
          body: 'Split on either separator freely. Blank rows drop out and stray surrounding quotes are stripped before fresh quoting.',
        },
        {
          icon: 'copy',
          title: 'Count confirms the list size',
          body: 'The result reports how many values made the list. Compare it with the pasted rows before using the clause.',
        },
      ],
      faqsHeading: 'SQL IN Clause Generator questions',
      faqs: [
        {
          question: 'What happens to blank lines in my paste?',
          answer:
            'They are ignored. Only entries holding characters reach the output, so a trailing line break never adds an empty quoted value.',
        },
        {
          question: 'Why is one value quoted and another not?',
          answer:
            'Quoting follows whether each entry parses as a number. Names and codes gain quotes while plain numbers stay bare. Unticking the checkbox leaves every entry unquoted.',
        },
        {
          question: 'How are quotes inside a value handled?',
          answer:
            'Each single quote inside a value becomes two single quotes. That matches the standard SQL escape, so names with apostrophes stay intact.',
        },
        {
          question: 'Does the tool remove duplicates or sort the list?',
          answer:
            'No. Every kept entry appears once per occurrence in paste order. Dedupe or sort the column before pasting when the filter needs unique values.',
        },
      ],
      relatedSlugs: ['sql-formatter', 'sql-minifier', 'sql-insert-generator'],
    },
  },
};

export default editorial;
