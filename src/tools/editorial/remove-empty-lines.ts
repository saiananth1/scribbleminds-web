import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Remove Blank Lines From Pasted Text',
      description:
        'Strip blank and whitespace-only lines from pasted lists, logs, and notes. Output joins survivors with single line breaks for clean copying.',
    },
    marketing: {
      subtitle:
        'Paste text with scattered blank gaps and keep only lines holding real characters, joined back into one compact block.',
      howToHeading: 'Strip blank lines from pasted text',
      howToSteps: [
        'Paste gappy text into Input lines, one entry per line with the blank gaps left in place.',
        'Select Remove Blank Lines to drop every empty or whitespace-only row at once.',
        'Read the Kept non-empty line count, then copy the compacted output.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Whitespace-only rows go too',
          body: 'Lines holding only spaces or tabs count as empty and drop, so indented gaps never survive the pass.',
        },
        {
          icon: 'sliders',
          title: 'Order and wording stay intact',
          body: 'Surviving lines keep their original sequence and spacing, rejoined with single breaks and no other edits.',
        },
      ],
      faqsHeading: 'Remove blank lines questions',
      faqs: [
        {
          question: 'Do lines with only spaces count as empty?',
          answer:
            'Yes. Each line is checked after trimming, so a row of spaces or tabs drops exactly like a truly empty row. Lines with any visible character stay, including their leading spaces.',
        },
        {
          question: 'What does the Kept non-empty line count mean?',
          answer:
            'It reports how many lines survived the pass. Compare it with your original line total to see how many gaps were removed.',
        },
        {
          question: 'Does the tool change spacing inside surviving lines?',
          answer:
            'No. Only whole empty rows are dropped, and survivors rejoin with single line breaks. Inner spaces, punctuation, and leading indentation stay exactly as pasted.',
        },
      ],
      relatedSlugs: ['unique-lines', 'sort-lines', 'line-counter'],
    },
  },
};

export default editorial;
