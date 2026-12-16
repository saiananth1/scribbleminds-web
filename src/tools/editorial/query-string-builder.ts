import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Query String Builder — Clean Encoded Params',
      description: 'List each parameter on its own line and receive one encoded query string, with special marks escaped and blank lines ignored.',
    },
    marketing: {
      subtitle: 'Turn one key=value pair per line into a clean encoded query string you can append to any link.',
      howToHeading: 'Build an encoded query string',
      howToSteps: [
        'Type one key=value pair per line into Input text.',
        'Select Query String Builder to encode every pair into one string.',
        'Copy the encoded output and append it to your link after a question mark.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'Reserved marks escaped',
          body: 'Ampersands, equals signs, and spaces inside values are escaped, so each pair survives intact inside the final string.',
        },
        {
          icon: 'file-text',
          title: 'One pair per line',
          body: 'Keys and values split at the first equals sign, blank lines drop out, and lines without one keep an empty value.',
        },
      ],
      faqsHeading: 'Query String Builder questions',
      faqs: [
        {
          question: 'How should each line be formatted?',
          answer: 'Write one pair per line as key=value. Extra spaces around the key or value are trimmed, and empty lines are skipped before counting.',
        },
        {
          question: 'How are spaces and symbols in my values encoded?',
          answer: 'Spaces become plus signs and reserved marks are escaped, so the string stays valid inside a link. Type values exactly as they should read, since pre-escaped text gets escaped a second time.',
        },
        {
          question: 'What does the pair count mean?',
          answer: 'It tells you how many non-blank lines were turned into pairs. A line without an equals sign still counts once, with an empty value.',
        },
        {
          question: 'Does the output include the leading question mark?',
          answer: 'No. The result is the bare encoded string, so add it after a question mark on a plain link or after an ampersand when the link already carries parameters.',
        },
      ],
      relatedSlugs: ['query-string-parser', 'utm-builder', 'url-codec'],
    },
  },
};

export default editorial;
