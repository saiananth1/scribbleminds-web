import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Unicode Escape Converter — Text to Codepoints',
      description:
        'Escape text to uppercase braced codepoint sequences or decode short and braced escapes back to readable characters for source strings.',
    },
    marketing: {
      subtitle:
        'Turn text into Unicode escape sequences for source files, or restore escapes to readable characters in one step.',
      howToHeading: 'Convert text to Unicode escapes',
      howToSteps: [
        'Paste or type into Text or Unicode escapes.',
        'Set Mode to Escape to \\u{...} for encoding or Unescape to UTF-8 for decoding.',
        'Select Convert Unicode, then copy the result.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Both escape styles decode',
          body: 'Decoding accepts braced sequences and four-digit short forms in either letter case, leaving other text untouched.',
        },
        {
          icon: 'text',
          title: 'One escape per character',
          body: 'Encoding emits an uppercase braced escape for every character, so accented letters and emoji keep exact codepoints.',
        },
        {
          icon: 'sliders',
          title: 'Switch direction without retyping',
          body: 'Mode toggles between escaping and unescaping without clearing the input, so round trips take two conversions.',
        },
      ],
      faqsHeading: 'Unicode Escape Converter questions',
      faqs: [
        {
          question: 'What does the encoded output look like?',
          answer:
            'Each character becomes its own uppercase braced escape. Café becomes four escapes ending in E9 for the accented letter.',
        },
        {
          question: 'Which escape forms can it decode?',
          answer:
            'It restores braced sequences and four-digit short forms in upper or lower case. Text around the escapes stays exactly as pasted.',
        },
        {
          question: 'How does it handle emoji?',
          answer:
            'Emoji becomes a single braced escape with its full codepoint. Decoding that escape returns the original symbol.',
        },
        {
          question: 'Does decoding change ordinary text?',
          answer:
            'No. Only escape patterns are replaced, and all other characters pass through unchanged.',
        },
      ],
      relatedSlugs: ['ascii-converter', 'hex-encoder', 'base64-codec'],
    },
  },
};

export default editorial;
