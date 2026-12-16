import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Find & Replace Text — Plain or Regex',
      description: 'Replace every occurrence across pasted text with literal matching or regex groups, optional case-insensitivity, and instant Copy output.',
    },
    marketing: {
      subtitle: 'Swap every occurrence of a phrase across pasted text using literal matching, case-insensitive matching, or a regular expression.',
      howToHeading: 'Replace text across a whole paste',
      howToSteps: [
        'Paste your draft into Source text.',
        'Type the phrase into Find and its replacement into Replace with, ticking Treat Find as regular expression or Case-insensitive when needed.',
        'Select Replace All, check the output text, then select Copy output.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Literal matching that respects symbols',
          body: 'Default mode treats Find as exact characters, so a+b matches only a+b and the replacement pastes literally without dollar-pattern surprises.',
        },
        {
          icon: 'zap',
          title: 'Regex groups with $1 and named capture',
          body: 'Tick the regex checkbox to match patterns like digits and reorder captures, turning Smith, John into John, Smith with $2, $1.',
        },
        {
          icon: 'copy',
          title: 'Empty Find leaves text untouched',
          body: 'Leaving Find blank returns Source text unchanged with no error, so an accidental run never corrupts a draft.',
        },
      ],
      faqsHeading: 'Find & Replace questions',
      faqs: [
        {
          question: 'Why did replacing cat also change category?',
          answer: 'There is no whole-word toggle. Plain matching replaces every non-overlapping occurrence from left to right, including matches inside longer words, so cat inside category becomes dogegory. Tick the regex checkbox and use word boundaries like \\bcat\\b to limit matches to whole words.',
        },
        {
          question: 'Why did $$ or $1 behave oddly in my replacement?',
          answer: 'In regex or case-insensitive mode the replacement interprets dollar patterns: $$ writes one $, $& repeats the match, and $1 inserts a capture group. In default literal mode the replacement pastes exactly as typed, so $$ stays as two characters.',
        },
        {
          question: 'What happens with an empty Find box?',
          answer: 'The tool returns Source text unchanged without an error, even with both checkboxes ticked. A Find phrase that matches nothing behaves the same way.',
        },
        {
          question: 'Why did ^ only match the first line?',
          answer: 'The regex runs without the multiline flag, so ^ anchors to the very start of the pasted text and $ to the very end. An invalid pattern such as a lone ( shows an Invalid regular expression error instead of replacing.',
        },
      ],
      relatedSlugs: ['text-cleaner', 'diff-checker', 'extract-from-text'],
    },
  },
};

export default editorial;
