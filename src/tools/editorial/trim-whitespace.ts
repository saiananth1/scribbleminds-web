import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Trim Whitespace — Clean Line Ends & Spacing',
      description: 'Trim leading and trailing spaces from every pasted line, or collapse inner tabs and spaces too, then copy the cleaned text.',
    },
    marketing: {
      subtitle: 'Strip stray spaces from the start and end of each line, or tidy inner spacing, without retyping the list.',
      howToHeading: 'Trim spaces from pasted text',
      howToSteps: [
        'Paste your text into Input text.',
        'Keep Mode on lines to trim the ends of every line, or switch to both to also collapse inner tabs and spaces.',
        'Select Trim Whitespace and copy the cleaned result.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Trims every line, keeps breaks',
          body: 'Each line is trimmed on its own, so line breaks and the order of your list stay exactly where they were.',
        },
        {
          icon: 'sliders',
          title: 'Both mode tidies inner gaps',
          body: 'The both option trims the whole passage and collapses each run of spaces or tabs into a single space.',
        },
        {
          icon: 'check',
          title: 'Status confirms the cleanup',
          body: 'The result line reads Trimmed surrounding whitespace once the cleaned text is ready to copy.',
        },
      ],
      faqsHeading: 'Trim Whitespace questions',
      faqs: [
        {
          question: 'Does Lines mode remove blank lines?',
          answer: 'No. Lines mode trims spaces from each line but keeps blank lines in place. To drop them, paste the trimmed result into Remove Empty Lines.',
        },
        {
          question: 'What exactly does the Both option change?',
          answer: 'Both trims the start and end of the whole passage and replaces every run of spaces or tabs with one space. Use it for single-line values; keep Lines for multi-line lists where inner spacing matters.',
        },
        {
          question: 'Does trimming change tabs between words in Lines mode?',
          answer: 'No. Lines mode only removes leading and trailing whitespace. Tabs between words survive unless you switch Mode to both.',
        },
      ],
      relatedSlugs: ['remove-extra-spaces', 'remove-empty-lines', 'text-cleaner'],
    },
  },
};

export default editorial;
