import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

type Editorial = Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>>;

const sampleInput = '{"site":"Scribbleminds","offline":true,"categories":["pdf","image","developer"]}';

const sampleSortedOutput = `{
  "categories": [
    "pdf",
    "image",
    "developer"
  ],
  "offline": true,
  "site": "Scribbleminds"
}`;

const editorial: Editorial = {
  en: {
    seo: {
      title: 'JSON Formatter & Validator — Minify or Sort Keys',
      description: 'Check JSON syntax, format with 2 or 4 spaces, minify, or sort object keys in your browser. Copy the result or download formatted.json.',
      heading: 'JSON Formatter & Validator',
    },
    marketing: {
      subtitle: 'Format a response for review, minify it for export, or press Format JSON to see where a syntax check fails.',
      trustBullets: [
        'Paste JSON or import a .json or .txt file',
        'Choose two spaces, four spaces, or minified output',
        'Format and download on your device',
      ],
      example: {
        title: 'Sort object keys and keep array order',
        input: sampleInput,
        output: sampleSortedOutput,
        note: 'Select Try sample, leave Indentation on 2 spaces, and turn on Sort object keys A–Z. The categories array keeps its original item order.',
      },
      features: [
        {
          icon: 'info',
          title: 'Find a syntax error without losing your input',
          body: 'Press Format JSON to see the browser’s error message. Look for common mistakes such as trailing commas, single quotes, or comments.',
        },
        {
          icon: 'file-text',
          title: 'Export the full result from a shortened preview',
          body: 'The preview shows up to 600 lines or 120,000 characters. Copy output and Download formatted.json use the whole formatted result.',
        },
      ],
      howToHeading: 'Format and check your JSON',
      howToSteps: [
        'Paste into JSON input, import a local file, or load Try sample.',
        'Set Indentation and decide whether to sort object keys.',
        'Select Format JSON to check syntax, then copy or download the result.',
      ],
      faqsHeading: 'JSON Formatter',
      faqs: [
        {
          question: 'Why does an error only appear when I press Format JSON?',
          answer: 'The live preview checks quietly while you type. Press Format JSON to see a syntax message and keep the original input available for corrections.',
        },
        {
          question: 'What does Sort object keys A–Z do to nested objects and arrays?',
          answer: 'It sorts keys in nested objects and preserves the order of array items. Array-index keys such as “2” and “10” appear in numeric order before other keys because of JavaScript’s output order.',
        },
        {
          question: 'What happens to duplicate keys?',
          answer: 'If a key appears more than once in the same object, the parser keeps its last value. Review duplicates before formatting if you need to preserve every value.',
        },
        {
          question: 'Will large integer IDs keep their exact digits?',
          answer: 'Integers outside the range −9,007,199,254,740,991 to 9,007,199,254,740,991 can lose precision. Store long IDs as strings in the source JSON to keep their exact digits.',
        },
      ],
    },
  },
};

export default editorial;
