import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Regex Pattern Library — Email, URL & Date',
      description: 'Browse ten copy-ready JavaScript patterns for emails, URLs, dates and UUIDs. Type a keyword to filter the table, then copy a pattern into your code.',
    },
    marketing: {
      subtitle: 'Search ten ready-made patterns for everyday formats, copy one into your code, and test it against your own text.',
      howToHeading: 'Find a ready-made pattern',
      howToSteps: [
        'Type a keyword such as email into Input text, or leave it blank to see all ten patterns.',
        'Select Regex Patterns to refresh the filtered table of names, patterns, and uses.',
        'Copy the pattern from the Pattern column and paste it into your code or a tester.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Keyword filtering across names and uses',
          body: 'Typing email or date narrows the table to matching entries, and clearing the box restores the full list of ten.',
        },
        {
          icon: 'copy',
          title: 'Copy-ready patterns with plain guidance',
          body: 'Each row pairs the pattern with a short note on what it accepts, so you know when a loose match needs tightening.',
        },
        {
          icon: 'text',
          title: 'Everyday formats in one place',
          body: 'Email, URL, IPv4, ISO date, UUID, hex color, phone, slug, password strength, and version checks sit side by side.',
        },
      ],
      faqsHeading: 'Regex Patterns questions',
      faqs: [
        {
          question: 'What happens if I leave Input text empty?',
          answer: 'Leaving the box empty shows the full list of ten patterns. Type any word to narrow the table to entries whose name or use mentions it.',
        },
        {
          question: 'Do these patterns validate input strictly?',
          answer: 'Some entries are deliberately loose, such as the URL and phone rows that catch common shapes rather than every edge case. Treat the library as a starting point and confirm strict cases with Regex Tester.',
        },
        {
          question: 'How do I use a copied pattern in my code?',
          answer: 'Paste it into a regular expression in your language and test it against real samples before shipping. Regex Tester shows match positions, while Regex Match Extractor lists every hit.',
        },
        {
          question: 'Why does my keyword show no rows?',
          answer: 'The filter only matches words in the pattern name or its short use note, not the pattern text itself. Try a broader word such as date or color, or clear the box to restore the full list.',
        },
      ],
      relatedSlugs: ['regex-tester', 'regex-escape', 'regex-match-extractor'],
    },
  },
};

export default editorial;
