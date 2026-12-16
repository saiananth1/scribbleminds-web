import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Strikethrough Text for Posts and Messages',
      description:
        'Add a struck-through effect to plain words for captions and chats. Paste any text, keep spaces and line breaks, then copy the Unicode result.',
    },
    marketing: {
      subtitle:
        'Paste plain words to get struck-through Unicode letters that paste into captions, bios, and chat messages.',
      howToHeading: 'Strike through words for any post',
      howToSteps: [
        'Paste or type your words into Input text.',
        'Select Strikethrough Text to draw the line through every visible character.',
        'Copy the output and check spacing and line breaks before pasting it onward.',
      ],
      features: [
        {
          icon: 'text',
          title: 'Every visible character takes the line',
          body: 'Letters, digits, and punctuation each gain the strike mark. Spaces and line breaks pass through, so words and rows keep their shape.',
        },
        {
          icon: 'copy',
          title: 'Plain text you can paste anywhere',
          body: 'The result is plain text that lives in the output box. Copy it straight into captions, bios, comments, and chat messages.',
        },
        {
          icon: 'info',
          title: 'Marks travel with the letters',
          body: 'The line is part of each character, not document formatting. Some apps, fonts, and screen readers announce or show the marks differently.',
        },
      ],
      faqsHeading: 'Strikethrough Text questions',
      faqs: [
        {
          question: 'Why do the spaces between my words look untouched?',
          answer:
            'The tool adds the strike mark to visible characters only. Spaces and line breaks pass through unchanged, which keeps words apart and rows on their own lines.',
        },
        {
          question: 'Will the crossed effect show everywhere I paste it?',
          answer:
            'Most modern phones and browsers draw the line through each letter. A few older apps or fonts may show gaps instead, so check the exact caption, bio, or message first.',
        },
        {
          question: 'How do I get plain words back after converting?',
          answer:
            'Keep a copy of the original before you convert. You can also paste the struck result into Fancy To Plain Text, which strips the marks and returns normal letters.',
        },
      ],
      relatedSlugs: ['bold-text-generator', 'italic-text-generator', 'fancy-to-plain-text'],
    },
  },
};

export default editorial;
