import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Shuffle Lines into a Random Order',
      description: 'Paste a list and reorder its lines randomly for prize draws, team picks, and study drills, then copy the shuffled result.',
    },
    marketing: {
      subtitle: 'Paste lines one per line, shuffle them into a random order, and copy the result for draws, picks, or practice.',
      howToHeading: 'Shuffle a list in seconds',
      howToSteps: [
        'Paste your items into Lines to shuffle, one item per line.',
        'Select Shuffle Lines to reorder the whole list randomly.',
        'Copy the shuffled result, and run again for a fresh order when needed.',
      ],
      features: [
        {
          icon: 'zap',
          title: 'Fresh random order every run',
          body: 'Each run produces a new random order. Run again until the sequence suits the draw or drill.',
        },
        {
          icon: 'rotate',
          title: 'Blank rows shuffle along too',
          body: 'Blank rows move like any other line. Tidy the list first when gaps should not appear in the result.',
        },
        {
          icon: 'text',
          title: 'Line content stays intact',
          body: 'Only order changes. Spelling, spacing, and punctuation inside each line carry over exactly.',
        },
      ],
      faqsHeading: 'Shuffle Lines questions',
      faqs: [
        {
          question: 'Will I get the same order twice?',
          answer: 'Possibly, especially with short lists where repeats are likely. Each run reshuffles from scratch, so run again whenever the order looks too close to the original.',
        },
        {
          question: 'Do blank lines disappear?',
          answer: 'No. Blank rows count as lines and land in random positions with the rest. Clear them first with Remove Empty Lines when the shuffled list should read as one compact block.',
        },
        {
          question: 'What does the count line mean?',
          answer: 'The Shuffled N line(s) note confirms how many rows were reordered, including any blanks. It is a confirmation of scope, not part of the text to copy.',
        },
        {
          question: 'Does shuffling edit text or remove duplicates?',
          answer: 'No. Only the order changes, and repeated lines keep each of their places. Use Sort Lines to reorder by rule or Remove Duplicate Lines when each entry should appear once.',
        },
      ],
      relatedSlugs: ['sort-lines', 'reverse-lines', 'unique-lines'],
    },
  },
};

export default editorial;
