import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Fancy Text Generator — Stylish Unicode Letters',
      description: 'Turn plain Latin letters into bold, italic, or monospace Unicode lookalikes for bios and headings. Pick a style and copy characters that paste anywhere.',
    },
    marketing: {
      subtitle: 'Paste everyday words and get stylish Unicode letters for bios, captions, and headings while numbers and emoji stay unchanged.',
      howToHeading: 'Style plain letters in three steps',
      howToSteps: [
        'Type or paste everyday words into Input text.',
        'Choose Serif Bold, Serif Italic, or Monospace from Unicode style.',
        'Select Style Text, then copy the styled letters into your bio or heading.',
      ],
      features: [
        {
          icon: 'text',
          title: 'Three Unicode letter styles',
          body: 'Map plain A to Z into serif bold, serif italic, or monospace ranges while word spacing and line breaks stay exactly as typed.',
        },
        {
          icon: 'eye',
          title: 'Non-letters pass through visibly',
          body: 'Digits, accented letters, punctuation, and emoji keep their original shape, so you can spot at a glance which characters did not change.',
        },
        {
          icon: 'copy',
          title: 'Characters paste as plain text',
          body: 'The output uses distinct Unicode symbols rather than formatting, so styled words paste into bios, captions, and messages.',
        },
      ],
      faqsHeading: 'Fancy Text Generator questions',
      faqs: [
        {
          question: 'Why did my numbers stay plain while the letters changed?',
          answer: 'This tool maps only unaccented Latin letters, so digits keep their original shape in every style. When a heading mixes words and a year, expect the year to look plain beside the styled words.',
        },
        {
          question: 'Why does one letter stay plain inside an otherwise styled word?',
          answer: 'Accented letters and characters from other scripts have no match in these Unicode ranges, so they pass through unchanged. Check the output and retype that character without its accent when you want a fully styled word.',
        },
        {
          question: 'Will my styled words look the same in every app?',
          answer: 'Most modern phones and browsers render these letter ranges, while older systems may show boxes instead. Styled words are also distinct symbols rather than formatting, so search and screen readers read them differently from plain text.',
        },
      ],
      relatedSlugs: ['bold-text-generator', 'italic-text-generator', 'upside-down-text'],
    },
  },
};

export default editorial;
