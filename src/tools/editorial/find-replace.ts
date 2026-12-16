import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Find & Replace Text — Exact & Regex Edits',
      description: 'Replace exact phrases or regular expression patterns across pasted text with case-insensitive matching and capture-group support.',
    },
    marketing: {
      subtitle: 'Swap repeated terms, clean formatting patterns, or rewrite structured strings across a whole block of text at once.',
      howToHeading: 'Find and replace across your text',
      howToSteps: [
        'Paste the text you want to edit into Source text and select Replace All to reveal the search fields.',
        'Enter terms in Find and Replace with, toggling Case-insensitive or Treat Find as regular expression when needed.',
        'Select Replace All again, verify the preview, and select Copy output.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Exact text or JavaScript regex',
          body: 'Default mode matches literal punctuation such as a+b safely, while regex mode supports patterns like \\d+ and capture groups.',
        },
        {
          icon: 'sliders',
          title: 'Case-insensitive toggle for both modes',
          body: 'Match uppercase and lowercase variants together in either literal text mode or regular expression mode without rewriting your pattern.',
        },
        {
          icon: 'info',
          title: 'Safe empty Find and deletion support',
          body: 'Leaving Find empty returns Source text unchanged, while leaving Replace with empty deletes every match cleanly.',
        },
      ],
      faqsHeading: 'Find & Replace Text questions',
      faqs: [
        {
          question: 'Why does Replace with treat $1 or $$ differently when checkboxes are turned on?',
          answer: 'In default literal mode, Replace with inserts characters such as $$, $&, and $1 exactly as typed. When either Case-insensitive or Treat Find as regular expression is checked, replacement runs through JavaScript String.replace, so $1, $<name>, $&, and $$ (for a literal dollar sign) are interpreted as replacement tokens.',
        },
        {
          question: 'Is there a whole-word toggle or a match count?',
          answer: 'No. Plain mode replaces substrings anywhere inside words—so replacing “cat” with “dog” turns “category” into “dogegory”—and no match count is shown. To match whole words only, check Treat Find as regular expression and wrap the term in word boundaries like \\bcat\\b.',
        },
        {
          question: 'Why did ^ or \\n behave unexpectedly in regex mode?',
          answer: 'Regex mode compiles with the global (g) flag and optional case-insensitive (i) flag, without the multiline (m) flag, so ^ and $ match the start and end of the entire Source text rather than each line. In Replace with, typing \\n inserts literal backslash-n rather than a line break.',
        },
        {
          question: 'What happens if Find is empty or a regex pattern has syntax errors?',
          answer: 'An empty Find box always leaves Source text unchanged even when Replace with is filled in. Invalid regular expression syntax displays an “Invalid regular expression” alert instead of modifying your text.',
        },
      ],
      relatedSlugs: ['text-cleaner', 'regex-tester', 'diff-checker'],
    },
  },
};

export default editorial;
