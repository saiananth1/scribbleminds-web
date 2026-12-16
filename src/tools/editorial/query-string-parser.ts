import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Parse Query Strings Into a Clear Table',
      description:
        'Paste a full link or bare query to list every decoded parameter in order, with repeats kept separate and plain-text copy included.',
    },
    marketing: {
      subtitle:
        'Paste a full address or query string and read every decoded parameter as a clear name and value pair.',
      howToHeading: 'Break down a query string',
      howToSteps: [
        'Paste the full address or query string into Input text, with or without the leading question mark.',
        'Select Query String Parser to split the string into decoded name and value rows.',
        'Read the parameter count summary, then copy the table or plain-text list.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Full links and bare strings accepted',
          body: 'Paste a copied address or only the part after the question mark. Fragments after the hash are ignored before parsing.',
        },
        {
          icon: 'text',
          title: 'Decoded values in table order',
          body: 'Each pair appears as one Parameter and Value row in original order, with escapes decoded for reading.',
        },
        {
          icon: 'copy',
          title: 'Repeated names stay visible',
          body: 'When a name repeats, each occurrence keeps its own row so related selections stay separate instead of merging.',
        },
      ],
      faqsHeading: 'Query String Parser questions',
      faqs: [
        {
          question: 'Can I paste a full link or only the query part?',
          answer:
            'Both work. When the input holds a question mark, the tool parses everything after it and stops before any hash. Without a question mark, the whole input is treated as the query string.',
        },
        {
          question: 'How do repeated names appear?',
          answer:
            'Each occurrence becomes its own Parameter and Value row in the order it arrived. The plain-text copy lists them on separate lines in the same order.',
        },
        {
          question: 'Are encoded characters decoded?',
          answer:
            'Yes. Percent escapes are restored to readable characters before rows are shown. Copy the Value column when you need the decoded form.',
        },
        {
          question: 'What shows for a name without a value?',
          answer:
            'It still gets a row with an empty Value cell. The plain-text line shows the name followed by an equals sign and nothing after it.',
        },
      ],
      relatedSlugs: ['query-string-builder', 'url-parser', 'url-cleaner'],
    },
  },
};

export default editorial;
