import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'ROT13 Encode & Decode Text Instantly',
      description:
        'Rotate letters thirteen places to hide spoilers or decode puzzles. Numbers and symbols stay intact, and a second pass restores the original text.',
    },
    marketing: {
      subtitle:
        'Hide spoilers or decode puzzles by rotating every letter thirteen places while numbers and punctuation stay exactly as typed.',
      howToHeading: 'Rotate text with ROT13',
      howToSteps: [
        'Paste or type your message into Text to rotate.',
        'Select Apply ROT13 to shift each letter thirteen places.',
        'Copy the result, and run it through again to restore the original.',
      ],
      features: [
        {
          icon: 'rotate',
          title: 'Symmetric by design',
          body: 'Encoding and decoding use the same step, so running the output through again returns the starting text.',
        },
        {
          icon: 'text',
          title: 'Letters only change',
          body: 'Numbers, spaces, punctuation, and accented characters pass through untouched while plain A to Z letters rotate.',
        },
        {
          icon: 'eye',
          title: 'Case stays matched',
          body: 'Uppercase stays uppercase and lowercase stays lowercase, so names and sentence shapes remain easy to spot.',
        },
      ],
      faqsHeading: 'ROT13 questions',
      faqs: [
        {
          question: 'How do I decode ROT13 text?',
          answer:
            'Use the same step. Paste the coded text into Text to rotate and select Apply ROT13, and the symmetric shift returns the original message.',
        },
        {
          question: 'Why did some characters stay the same?',
          answer:
            'Only plain English letters rotate. Numbers, spaces, punctuation, and accented letters pass through unchanged by design.',
        },
        {
          question: 'Can ROT13 protect passwords or private data?',
          answer:
            'No. Anyone can reverse it instantly since the shift is fixed and well known. Use it for spoilers and puzzles, not secrets.',
        },
        {
          question: 'What happens to capital letters?',
          answer:
            'Capitals rotate within A to Z and stay capital. Small letters rotate within a to z and stay small.',
        },
      ],
      relatedSlugs: ['morse-code', 'ascii-converter', 'base64-codec'],
    },
  },
};

export default editorial;
