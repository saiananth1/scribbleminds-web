import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Small Caps Text Maker — Stylish Unicode Headings',
      description:
        'Turn plain headings into small-caps Unicode letters that paste into bios and posts. Input lowercases first, while numbers and punctuation stay unchanged.',
    },
    marketing: {
      subtitle:
        'Paste any heading or short line and get small-caps Unicode letters that paste into bios, captions, and messages.',
      howToHeading: 'Make small-caps headings that paste anywhere',
      howToSteps: [
        'Paste or type your heading into Input text.',
        'Select Small Caps Text to lowercase the line and swap every letter for its small capitals match.',
        'Copy the output after checking the letter x and digits, which keep their plain shape.',
      ],
      features: [
        {
          icon: 'text',
          title: 'Whole line converts at once',
          body: 'Every letter maps to its small capitals match while spaces, punctuation, digits, and line breaks pass through untouched.',
        },
        {
          icon: 'wand',
          title: 'Input case does not matter',
          body: 'The tool lowercases everything first, so shouting headlines and mixed case settle into the same even small capitals line.',
        },
        {
          icon: 'eye',
          title: 'One x and q quirk to check',
          body: 'The letter x keeps its plain shape and q becomes an o-style lookalike, so scan short headings before posting them.',
        },
      ],
      faqsHeading: 'Small Caps Text questions',
      faqs: [
        {
          question: 'Why does my heading come out looking lowercase even when I type capitals?',
          answer:
            'The tool lowercases the whole input before mapping each letter. Capitals, lowercase, and mixed case all give the same small capitals line.',
        },
        {
          question: 'Why did the x in my word stay plain?',
          answer:
            'The small capitals set has no distinct match for x, so it passes through unchanged. Typing box gives ʙᴏx, with the plain x sitting beside converted letters.',
        },
        {
          question: 'Do numbers and punctuation change?',
          answer:
            'No. Digits, spaces, punctuation, and line breaks pass through exactly as typed. Only plain unaccented letters swap into small capitals matches.',
        },
        {
          question: 'Will small caps show everywhere I paste them?',
          answer:
            'Most modern phones and browsers draw these Unicode letters. A few older apps or fonts may show boxes instead, so check the exact bio, caption, or message first.',
        },
      ],
      relatedSlugs: ['bold-text-generator', 'italic-text-generator', 'bubble-text'],
    },
  },
};

export default editorial;
