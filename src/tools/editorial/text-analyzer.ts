import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Text Analyzer — Words, Sentences & Frequency',
      description: 'Measure words, unique terms, sentences, paragraphs, average word length, and top repeated words from pasted drafts in one summary table.',
    },
    marketing: {
      subtitle: 'Inspect the structure and repeated vocabulary of a draft before editing, tightening word choice, or checking formatting limits.',
      howToHeading: 'Analyze draft counts and word frequency',
      howToSteps: [
        'Paste your text into Input text.',
        'Select Text Analyzer to open the summary table and live workspace.',
        'Review the row metrics and top repeated words, then edit Input text to recheck.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Ten structure metrics at once',
          body: 'Lists words, unique words, characters with and without spaces, sentences, paragraphs, lines, average length, longest word, and reading time.',
        },
        {
          icon: 'search',
          title: 'Top eight repeated words',
          body: 'Normalizes case and strips outer punctuation to rank the eight most frequent words in your paste with occurrence counts.',
        },
        {
          icon: 'sliders',
          title: 'Live updates while revising',
          body: 'Once the workspace is open, editing Input text recalculates every row automatically without pressing Text Analyzer again.',
        },
      ],
      faqsHeading: 'Text Analyzer questions',
      faqs: [
        {
          question: 'Why does Longest word or Average word length include punctuation?',
          answer: 'Word count splits on whitespace without stripping punctuation first, so a trailing period on “time.” adds one character to both Average word length and Longest word. Unique words and the top-words frequency list strip punctuation except apostrophes.',
        },
        {
          question: 'Are capitalized and lowercase copies of a word counted separately?',
          answer: 'No. Unique words and the top-eight frequency rows convert every word to lowercase first, so “Fast” and “fast” count together as one term.',
        },
        {
          question: 'How does Text Analyzer count sentences and paragraphs?',
          answer: 'Sentences split at runs of periods, exclamation marks, or question marks, while paragraphs split only on blank lines. Single line breaks increase Lines without creating a new paragraph.',
        },
        {
          question: 'What reading speed is used for the Reading time row?',
          answer: 'Text Analyzer fixes reading speed at 220 words per minute and rounds up to the next whole minute, returning 0 min for empty text and ~1 min for 1 to 220 words.',
        },
      ],
      relatedSlugs: ['reading-time', 'sentence-counter', 'paragraph-counter'],
    },
  },
};

export default editorial;
