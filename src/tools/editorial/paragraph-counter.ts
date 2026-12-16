import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Paragraph Counter — Total & Word Breakdown',
      description: 'Count blank-line paragraphs in a draft and review a per-paragraph word count breakdown for the first twenty blocks.',
    },
    marketing: {
      subtitle: 'Check total paragraph count and compare individual paragraph lengths across essays, emails, and structured notes.',
      howToHeading: 'Count paragraphs and compare word totals',
      howToSteps: [
        'Paste your draft into Input text with blank lines separating paragraphs.',
        'Select Paragraph Counter to calculate total and per-paragraph counts.',
        'Scan the numbered paragraph rows to spot oversized or sparse blocks.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Per-paragraph word counts and snippets',
          body: 'Lists each of the first 20 paragraphs with its word count and a 60-character opening preview right under the total.',
        },
        {
          icon: 'info',
          title: 'Blank lines define paragraph breaks',
          body: 'Requires an empty line between blocks, ignoring extra leading or trailing blank lines while keeping single line breaks grouped.',
        },
      ],
      faqsHeading: 'Paragraph Counter questions',
      faqs: [
        {
          question: 'Why did pressing Enter once not increase the paragraph count?',
          answer: 'Paragraph Counter only splits blocks where a blank line separates them. Pressing Enter once keeps consecutive lines inside the same paragraph, even when they look like separate lines on screen.',
        },
        {
          question: 'Does a blank line containing spaces still separate paragraphs?',
          answer: 'Yes. The separator matches two newlines even when spaces or tabs sit on the blank line between them, and empty blocks at the start, middle, or end are ignored.',
        },
        {
          question: 'What happens if my document has more than 20 paragraphs?',
          answer: 'The Paragraphs row still reports the exact total across your entire paste, while the detailed numbered breakdown displays the first 20 paragraphs so the output table stays readable.',
        },
      ],
      relatedSlugs: ['text-analyzer', 'sentence-counter', 'remove-extra-spaces'],
    },
  },
};

export default editorial;
