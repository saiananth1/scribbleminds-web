import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Octal Converter — Text to Octal Codes',
      description: 'Turn text into three-digit octal byte groups, or paste octal back into readable words, with encode and decode modes side by side.',
    },
    marketing: {
      subtitle: 'Encode words into three-digit octal byte values, or decode octal groups back into readable text, in one instant converter.',
      howToHeading: 'Convert text to octal or back',
      howToSteps: [
        'Paste or type your text into Input text.',
        'Set Mode to encode for text to octal, or decode for octal to text.',
        'Select Octal Converter and copy the converted output.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Three-digit groups per byte',
          body: 'Encoding writes every UTF-8 byte as a zero-padded trio, so Hi reads 110 151 with one group per byte.',
        },
        {
          icon: 'check',
          title: 'Whitespace-separated decoding',
          body: 'Decoding reads space-separated octal bytes, so 110 151 returns Hi and extra spacing between groups is ignored.',
        },
        {
          icon: 'shield',
          title: 'Bad bytes flagged by value',
          body: 'Any group outside the byte range stops the run with the offending value named, so a typo never silently becomes the wrong character.',
        },
      ],
      faqsHeading: 'Octal Converter questions',
      faqs: [
        {
          question: 'Why does encoding add a leading zero to short values?',
          answer: 'Every byte is padded to three digits so groups line up and stay splittable on spaces. Without padding, neighboring bytes would blur together and decoding could not tell where one ends.',
        },
        {
          question: 'Why did decoding fail on my paste?',
          answer: 'Each group must use only the digits 0 through 7 and land within one byte. Look for stray 8s or 9s first. Then check for groups glued together without a space.',
        },
        {
          question: 'Do accented letters encode to one group?',
          answer: 'No. One group stands for one byte, and accented letters need several UTF-8 bytes. Decoding the full run of groups restores the original character.',
        },
        {
          question: 'Can I decode octal pasted with line breaks?',
          answer: 'Pasting with line breaks works, because decoding splits on any whitespace. Tabs and newlines between groups behave exactly like spaces.',
        },
      ],
      relatedSlugs: ['binary-converter', 'ascii-converter', 'code-point-converter'],
    },
  },
};

export default editorial;
