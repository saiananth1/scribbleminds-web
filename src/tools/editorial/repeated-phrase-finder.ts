import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Find Repeated Phrases in Draft Text',
      description: 'Paste a draft to list every phrase used more than once, ranked by count. Set phrase length from two to six words; the table caps at thirty rows.',
    },
    marketing: {
      subtitle: 'Paste a draft to surface the multi-word phrases you repeat, ranked by count so the worst tics are easy to rewrite.',
      howToHeading: 'Spot repeated phrases',
      howToSteps: [
        'Paste your draft into Input text.',
        'Set Phrase Size to the phrase length you want to check.',
        'Select Repeated Phrase Finder and read the ranked Phrase table with its Occurrences counts.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Ranked repeats table',
          body: 'Repeats sort by count descending with ties keeping first-appearance order, capped at thirty rows for long drafts.',
        },
        {
          icon: 'sliders',
          title: 'Adjustable phrase length',
          body: 'Phrase Size sets the sliding window, falling back to the default when the entry is empty or out of range.',
        },
        {
          icon: 'eye',
          title: 'Case folds together',
          body: 'Matching lowercases every word first, so sentence-start capitals never split a repeated phrase into separate rows.',
        },
      ],
      faqsHeading: 'Repeated Phrase Finder questions',
      faqs: [
        {
          question: 'Why does changing Phrase Size change the results?',
          answer: 'Each setting builds different sliding windows, so a repeat found at one length may vanish at another while new repeats appear. Shorter windows catch small tics and longer windows catch stock sentences.',
        },
        {
          question: 'Why do capitalised words count together with lowercase ones?',
          answer: 'Every word is lowercased before counting, so capitals at sentence starts never split a phrase. Punctuation between words is ignored for the same reason.',
        },
        {
          question: 'What does an empty result mean?',
          answer: 'A bare Phrase and Occurrences header with a zero count means no window of the current length appears more than once. Shorten the size or paste more text before concluding the draft is clean.',
        },
        {
          question: 'Why do single repeated words never appear?',
          answer: 'The tool counts multi-word windows only, so lone repeats never qualify no matter how often they occur. Run the same draft through Duplicate Word Finder to catch those.',
        },
      ],
      relatedSlugs: ['duplicate-word-finder', 'word-count', 'text-analyzer'],
    },
  },
};

export default editorial;
