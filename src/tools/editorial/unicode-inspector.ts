import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Unicode Inspector — Character Codes & Bytes',
      description:
        "Paste text to inspect every character's code point, UTF-8 byte count, UTF-16 units, and type class in a one-row-per-character results table.",
    },
    marketing: {
      subtitle:
        "Paste any text to see each character's code point, byte size, and type in a clear one-row-per-character table.",
      howToHeading: 'Inspect every character in your text',
      howToSteps: [
        'Paste or type your text into Input text.',
        'Select Unicode Inspector to build one table row per character.',
        'Read the code point, byte counts, and class in each row to find odd characters.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Spot lookalike characters',
          body: 'Cyrillic lookalikes and hidden spaces show different code points, so pasted text that looks identical reveals its true characters.',
        },
        {
          icon: 'text',
          title: 'Byte size per character',
          body: 'Each row shows UTF-8 byte length beside UTF-16 units, so multi-byte letters and emoji stand out from plain ASCII at a glance.',
        },
        {
          icon: 'grid',
          title: 'Type class for every row',
          body: 'Characters are labelled letter, number, punctuation, symbol, whitespace, or other, which helps when cleaning messy input.',
        },
      ],
      faqsHeading: 'Unicode Inspector questions',
      faqs: [
        {
          question: 'What does the Class column tell me?',
          answer:
            'It labels each character as whitespace, letter, number, punctuation, symbol, or other. Use it to tell spaces and punctuation apart from letters when pasted text misbehaves.',
        },
        {
          question: 'Why does an emoji show two UTF-16 units?',
          answer:
            'Characters beyond the basic multilingual plane need a surrogate pair, so they count as two UTF-16 units. The same emoji still counts as one table row with four UTF-8 bytes.',
        },
        {
          question: 'What happens when I paste very long text?',
          answer:
            'Only the first 500 characters become table rows, and the count line reflects the rows shown. Trim the paste to the part you want to inspect.',
        },
        {
          question: 'Why does a space appear as ␣?',
          answer:
            'A plain space would leave a blank cell, so the tool shows a visible marker instead. The row still carries the real code point U+0020 and the whitespace class.',
        },
      ],
      relatedSlugs: ['code-point-converter', 'whitespace-visualizer', 'octal-converter'],
    },
  },
};

export default editorial;
