import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Reverse Line Order — Flip Lists Bottom Up',
      description: 'Flip pasted lines from bottom to top in one step for agendas, logs, and countdowns, keeping every line exactly intact.',
    },
    marketing: {
      subtitle: 'Paste a multi-line list to flip it upside down, newest first, with blank lines and spacing preserved in place.',
      howToHeading: 'Flip a list upside down',
      howToSteps: [
        'Paste your lines into Input lines, one item per line.',
        'Select Reverse Lines to flip the whole block from bottom to top.',
        'Copy the reversed list and check the first and last entries.',
      ],
      features: [
        {
          icon: 'rotate',
          title: 'Whole block flips at once',
          body: 'Every line including blanks moves to its mirror position, so the last line becomes first with nothing dropped.',
        },
        {
          icon: 'info',
          title: 'No count line to read',
          body: 'Unlike counters and sorters, this tool returns text only, so verify the flip by comparing the endpoints.',
        },
        {
          icon: 'copy',
          title: 'Characters stay untouched',
          body: 'Only line order changes. Spelling, punctuation, leading spaces, and separators inside each line survive exactly.',
        },
      ],
      faqsHeading: 'Reverse Line Order questions',
      faqs: [
        {
          question: 'Do blank lines disappear?',
          answer: 'No. Blank lines are lines too and flip along with the rest, landing in mirror positions. Strip them first with Remove Empty Lines if the reversed list should be compact.',
        },
        {
          question: 'How is this different from Sort Lines in reverse?',
          answer: 'This tool only mirrors the current order with no comparison and no count line. Sort Lines reorders by locale or length rules and reports how many lines it sorted.',
        },
        {
          question: 'Does it handle Windows line endings?',
          answer: 'Yes. Lines split on both Unix and Windows breaks, so pasted Windows text flips cleanly and rejoins with single newlines.',
        },
      ],
      relatedSlugs: ['sort-lines', 'shuffle-lines', 'remove-empty-lines'],
    },
  },
};

export default editorial;
