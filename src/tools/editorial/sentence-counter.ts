import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Sentence Counter — Total & Average Length',
      description: 'Count sentences across pasted text and calculate average words per sentence to review pacing and spot long runs quickly.',
    },
    marketing: {
      subtitle: 'Check how many sentences make up a draft and see the average word count per sentence as you revise.',
      howToHeading: 'Count sentences and check length',
      howToSteps: [
        'Paste your draft into Input text.',
        'Select Sentence Counter to populate the summary rows.',
        'Compare Sentences with Avg. words / sentence as you split or shorten long thoughts.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Total sentences and average pace',
          body: 'Displays total Sentences alongside Avg. words / sentence rounded to the nearest whole word in one compact table.',
        },
        {
          icon: 'info',
          title: 'Grouped punctuation stays one break',
          body: 'Consecutive terminators like ellipses (...) or combined marks (?!) count as a single sentence boundary rather than empty sentences.',
        },
      ],
      faqsHeading: 'Sentence Counter questions',
      faqs: [
        {
          question: 'Why did “Dr. Patel” or “v2.1” increase my sentence count?',
          answer: 'The counter splits text on runs of periods, exclamation points, and question marks without looking up abbreviations or decimals. Every standalone dot inside “Dr. Patel” or “v2.1” creates another segment.',
        },
        {
          question: 'Does text without a final period still count as a sentence?',
          answer: 'Yes. Any non-whitespace text before or after terminal punctuation counts as a segment, so a headline or closing line missing a period still increments Sentences by 1.',
        },
        {
          question: 'How is Avg. words / sentence calculated?',
          answer: 'It divides total whitespace-separated words in your trimmed paste by the sentence count and rounds to the nearest integer. Empty or whitespace-only input returns 0 for both rows.',
        },
      ],
      relatedSlugs: ['text-analyzer', 'paragraph-counter', 'reading-time'],
    },
  },
};

export default editorial;
