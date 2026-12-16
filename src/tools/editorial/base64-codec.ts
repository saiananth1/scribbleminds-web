import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Base64 Encode & Decode — Text Converter',
      description: 'Convert UTF-8 text to standard or URL-safe Base64 and decode strings back, with padding handled and errors reported verbatim.',
    },
    marketing: {
      subtitle: 'Encode text to padded standard or unpadded URL-safe Base64, or decode either alphabet back to readable text.',
      howToHeading: 'Convert text with Base64',
      howToSteps: [
        'Type or paste into Text or Base64 string.',
        'Set Operation to Encode to Base64 or Decode from Base64, and Variant to Standard Base64 or URL-safe.',
        'Select Convert Base64 and copy the result with Copy output.',
      ],
      features: [
        {
          icon: 'lock',
          title: 'URL-safe alphabet option',
          body: 'The URL variant swaps plus and slash for hyphen and underscore and drops padding, keeping tokens intact inside links.',
        },
        {
          icon: 'convert',
          title: 'Forgiving decoder input',
          body: 'Decoding trims outer whitespace, restores both alphabets, and re-pads short strings before converting to text.',
        },
        {
          icon: 'info',
          title: 'UTF-8 text throughout',
          body: 'Encoding starts from UTF-8 bytes, so accented letters and emoji round-trip instead of corrupting mid-decode.',
        },
      ],
      faqsHeading: 'Base64 Encoder questions',
      faqs: [
        {
          question: 'What do trailing = signs mean?',
          answer: 'Padding fills the output to a multiple of four characters. URL-safe output strips it, and the decoder re-adds it automatically.',
        },
        {
          question: 'Does Variant matter when decoding?',
          answer: 'No. Decoding accepts both alphabets under either setting, so paste first and convert without switching variants.',
        },
        {
          question: 'Why did decoding fail?',
          answer: 'Characters outside both Base64 alphabets, or a length that padding cannot repair, report Input is not valid Base64. Compare the string with its source.',
        },
      ],
      relatedSlugs: ['url-codec', 'hex-encoder', 'jwt-decoder'],
    },
  },
};

export default editorial;
