import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Word Counter — Characters, Lines & Read Time',
      description: 'Count words, characters with and without spaces, lines, sentences, paragraphs, and 220 WPM reading time as you type, paste, or import a text file.',
      heading: 'Online Word & Character Counter',
    },
    marketing: {
      subtitle: 'Check the length of a draft as you edit it. See which characters count toward the total and estimate how long the draft takes to read.',
      trustBullets: [
        'Counts update as you type or paste',
        'Accepts .txt, .md, and other plain-text files',
        'Processes your text on your device',
      ],
      example: {
        title: 'How a blank line changes the count',
        input: "Don't miss our well-known checklist!\n\nCheck draft limits early. Keep copy crisp.",
        output: [
          'Words: 12',
          'Characters (with spaces): 80',
          'Characters (no spaces): 68',
          'Lines: 3',
          'Sentences: 3',
          'Paragraphs: 2',
          'Estimated reading time: ~1 min (220 WPM)',
        ].join('\n'),
        note: '“Don’t” and “well-known” each count as one word. Ten spaces and two line breaks account for the difference between the character totals.',
      },
      features: [
        {
          icon: 'sliders',
          title: 'Choose the right count for your draft',
          body: 'For a word limit, use Words. For a character limit that includes spaces, use Characters (with spaces). If you need to submit the text through a form, check the count there too because its rules may differ.',
        },
        {
          icon: 'file-text',
          title: 'Count lines and paragraphs in pasted text',
          body: 'Explicit line breaks count toward Lines. A long line that wraps on screen is still one line. Blank lines separate paragraphs.',
        },
        {
          icon: 'info',
          title: 'Estimate reading time at 220 words per minute',
          body: 'The estimate divides the word count by 220 and rounds up to the next whole minute. A draft of 221 words displays an estimate of two minutes.',
        },
      ],
      howToHeading: 'Check the length of a draft',
      howToSteps: [
        'Type or paste into Text to analyze. Use Import text file to open a plain-text draft.',
        'Read the live counts in Output or select Count Text to calculate again.',
        'Compare the count you need with the limit you’re working toward.',
      ],
      faqsHeading: 'Word Counter',
      faqs: [
        {
          question: 'Which spaces count as characters?',
          answer: 'Characters (with spaces) includes spaces, tabs, and line breaks. Characters (no spaces) removes all whitespace before counting.',
        },
        {
          question: 'Do contractions and hyphenated words count as one word?',
          answer: 'Yes. The counter splits words at whitespace, so “don’t” and “well-known” each count once. A dash with spaces on both sides counts as a separate token.',
        },
        {
          question: 'How are sentences counted?',
          answer: 'The counter splits text at runs of periods, exclamation points, and question marks. The periods in abbreviations or decimal numbers can increase the count.',
        },
        {
          question: 'How does the counter handle emoji and languages without word spaces?',
          answer: 'Character counts use UTF-16 code units. An emoji like 🚀 takes two units, and some combined emoji take more. For writing without spaces, the word count measures whitespace-separated blocks.',
        },
        {
          question: 'Can I import a PDF or Word document?',
          answer: 'This editor reads plain text. Paste the text you want to count from your document, or import a .txt or .md file.',
        },
        {
          question: 'Does the counter upload my draft?',
          answer: 'Counting runs in your browser. Text you type, paste, or import stays on your device during counting.',
        },
      ],
    },
  },
};

export default editorial;
