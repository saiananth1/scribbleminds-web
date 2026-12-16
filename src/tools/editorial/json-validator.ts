import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'JSON Validator — Line & Column Error Finder',
      description:
        'Paste JSON to check its syntax, read the exact engine error message, and find the failing line, column, and offset before you fix it.',
    },
    marketing: {
      subtitle:
        'Paste JSON into Input text and press JSON Validator to see whether it parses, or exactly where the syntax breaks.',
      howToHeading: 'Check JSON syntax and read the error',
      howToSteps: [
        'Paste the text to check into Input text.',
        'Select JSON Validator to run the syntax check.',
        'Read the Valid or Invalid result, fix the reported line and column, and check again.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Exact engine message on failure',
          body: 'Invalid JSON returns the parser message verbatim, plus an error line, column, and offset whenever the message carries a position.',
        },
        {
          icon: 'file-text',
          title: 'Clean two-space reprint on success',
          body: 'Valid JSON returns the value re-printed with two-space indent, so duplicate keys resolve to their last value and odd number spellings normalize.',
        },
        {
          icon: 'search',
          title: 'Know when no line number appears',
          body: 'When the engine message carries no position, the tool reports the message alone. Your text stays in place for the next attempt.',
        },
      ],
      faqsHeading: 'JSON Validator questions',
      faqs: [
        {
          question: 'Why is there no line number for my error?',
          answer:
            'The line and column line appears only when the engine message includes a position number. Quoted-token errors, empty input, and some browsers never include one, so you get the message alone.',
        },
        {
          question: 'What does Valid JSON (object) mean?',
          answer:
            'It names the kind of the parsed value: object, array, string, number, boolean, or null. The label confirms the shape parsed, not that the data itself is correct.',
        },
        {
          question: 'Does validation change duplicate keys?',
          answer:
            'The re-printed output keeps only the last value for a repeated key, because that is what the parser produces. Check the output when every occurrence matters.',
        },
      ],
      relatedSlugs: ['json-formatter', 'json-viewer', 'json-schema'],
    },
  },
};

export default editorial;
