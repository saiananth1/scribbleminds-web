import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Clean Pasted Text — Trim Spaces and Blank Lines',
      description:
        'Tidy messy copied text with four cleanup modes that trim lines, collapse gaps, drop blanks, strip tags or links, and optionally dedupe.',
    },
    marketing: {
      subtitle:
        'Paste messy copied text and get back tidy lines with extra spaces trimmed, blanks removed, and tags or links stripped.',
      howToHeading: 'Clean messy text in seconds',
      howToSteps: [
        'Paste copied text into Messy text, keeping line breaks as they are.',
        'Choose a Cleaning mode: standard trim, dedupe, strip tags, or remove links.',
        'Select Clean Text, read the cleaned line count, then copy the output.',
      ],
      features: [
        {
          icon: 'wand',
          title: 'Four cleanup modes for common pastes',
          body: 'Standard tidy, dedupe, strip tags, or remove links each handle one pasting problem without extra settings.',
        },
        {
          icon: 'text',
          title: 'Whitespace normalized on every line',
          body: 'Each line is trimmed, wide gaps collapse to single spaces, and empty lines drop so lists paste cleanly elsewhere.',
        },
        {
          icon: 'check',
          title: 'Duplicate removal when lists repeat',
          body: 'The dedupe mode keeps the first copy of each cleaned line and drops later repeats in one pass.',
        },
      ],
      faqsHeading: 'Text Cleaner questions',
      faqs: [
        {
          question: 'What does the standard cleanup actually change?',
          answer:
            'It trims each line and collapses repeated spaces. Empty lines drop out. Wording and line order stay the same.',
        },
        {
          question: 'When should I pick the dedupe mode?',
          answer:
            'Choose it when a pasted list repeats entries after cleaning. It keeps the first copy of each cleaned line and drops later repeats. Stay on standard mode when repeats are intentional.',
        },
        {
          question: 'What do the two strip modes remove?',
          answer:
            'One mode removes markup tags and tidies the remaining words. The other removes web addresses and email addresses before trimming lines. Pick the one that matches what clutters your paste.',
        },
        {
          question: 'Does cleaning rewrite my words or reorder lines?',
          answer:
            'No. The tool only trims spacing, drops blanks, and applies the removals of the mode you picked. Your words and their order never change.',
        },
      ],
      relatedSlugs: ['unique-lines', 'sort-lines', 'remove-empty-lines'],
    },
  },
};

export default editorial;
