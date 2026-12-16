import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'URL Encoder & Decoder — Percent Code',
      description: 'Percent-encode text into URI components with UTF-8 sequences, or decode encoded strings back, with malformed input flagged.',
    },
    marketing: {
      subtitle: 'Encode a parameter value into percent escapes, or decode an encoded string back to readable text.',
      howToHeading: 'Encode or decode a URL value',
      howToSteps: [
        'Paste the value into URL or text.',
        'Set Operation to Encode URI component or Decode URI component.',
        'Select Convert URL and copy the converted output.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'Component-safe escaping',
          body: 'Encoding escapes reserved marks plus non-ASCII bytes, so values survive intact inside query strings.',
        },
        {
          icon: 'convert',
          title: 'Malformed input refused clearly',
          body: 'Decoding a stray percent sequence stops with a malformed-input message instead of guessing at the intended text.',
        },
      ],
      faqsHeading: 'URL Encoder questions',
      faqs: [
        {
          question: 'Should I encode a full URL?',
          answer: 'Usually not. The encoder escapes slashes, colons, and question marks too, which breaks the address structure. Encode each parameter value, then assemble the URL.',
        },
        {
          question: 'Why does a space become %20 instead of +?',
          answer: 'The component encoder writes spaces as %20 and leaves plus signs untouched. Decoding likewise keeps + as a literal plus rather than a space.',
        },
        {
          question: 'What triggers the malformed error?',
          answer: 'A percent sign not followed by two hex digits, such as a trailing % or %zz, cannot decode and is refused with the verbatim message.',
        },
      ],
      relatedSlugs: ['url-parser', 'query-string-parser', 'base64-codec'],
    },
  },
};

export default editorial;
