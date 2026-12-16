import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Duplicate Word Finder — Repeated Words',
      description: 'Find case-insensitive repeated words in drafts with occurrence counts, ranked highest first and capped at 50 rows.',
    },
    marketing: {
      subtitle: 'Paste a draft to see which words repeat, how often each appears, and where to tighten the wording first.',
      howToHeading: 'Spot overused words',
      howToSteps: [
        'Paste your draft into Draft text.',
        'Select Find Repeats to count case-insensitive letter and number runs.',
        'Rewrite the highest-count words first, then re-run to confirm the table shrinks.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Ranked by frequency',
          body: 'Repeats sort by count descending with first appearance breaking ties, capped at fifty rows for long drafts.',
        },
        {
          icon: 'eye',
          title: 'Case folds together',
          body: 'Sentence-start capitals never create a separate entry because matching lowercases everything before counting.',
        },
        {
          icon: 'info',
          title: 'Splitters reveal compounds',
          body: 'Apostrophes, hyphens, and underscores end tokens, so a hyphenated pair counts as two words, not one.',
        },
      ],
      faqsHeading: 'Duplicate Word Finder questions',
      faqs: [
        {
          question: 'Why do sentence-start capitals count with lowercase?',
          answer: 'Every token is lowercased before counting, so capitalisation never creates a separate entry. Sorting is by count only, with ties keeping first-appearance order.',
        },
        {
          question: 'Why do contractions count as two words?',
          answer: 'Apostrophes are not letters or digits, so a contraction splits around the mark into two tokens. Hyphenated and underscored compounds split the same way.',
        },
        {
          question: 'Why do numbers appear in the table?',
          answer: 'Tokens are letter and digit runs, so years and figures like 2026 count when repeated. There is no stop-word list, so common words like the appear too.',
        },
        {
          question: 'What does an empty table mean?',
          answer: 'Only the Word and Occurrences header row with a 0 repeated word(s) count means no word appears more than once, or the input holds only punctuation and emoji.',
        },
      ],
      relatedSlugs: ['repeated-phrase-finder', 'word-count', 'text-analyzer'],
    },
  },
};

export default editorial;
