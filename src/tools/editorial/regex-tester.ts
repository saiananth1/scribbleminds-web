import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Regex Tester — Matches, Groups & Replace',
      description: 'Test JavaScript regex patterns against pasted text, inspect match positions with capture groups, and preview $ replacements before use.',
    },
    marketing: {
      subtitle: 'Check a JavaScript pattern against pasted text, read each match position with its groups, and preview replacements.',
      howToHeading: 'Test a pattern against pasted text',
      howToSteps: [
        'Type the pattern into Regular expression pattern and set Flags (e.g. gi, gm).',
        'Paste the text to check into Test string.',
        'Select Test Regex to read match positions, then add an Optional replacement string to preview substitutions.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Match positions with group detail',
          body: 'With the g flag, every match lists its starting index plus captured groups; without g, the first match shows alone.',
        },
        {
          icon: 'convert',
          title: 'Replacement preview with $ patterns',
          body: 'Fill Optional replacement string with $1 or $& references to see the rewritten text under a Replaced Output heading.',
        },
        {
          icon: 'shield',
          title: 'Invalid patterns explained safely',
          body: 'A broken pattern stops with an Invalid regex message naming the fault instead of freezing; flags outside gimsuyd are ignored.',
        },
      ],
      faqsHeading: 'Regex Tester questions',
      faqs: [
        {
          question: 'Why do I see at most 200 matches?',
          answer: 'Global matching stops collecting after 200 entries so a loose pattern cannot flood the output. Tighten the pattern or shorten the test string to see the matches you care about.',
        },
        {
          question: 'What changes when I remove the g flag?',
          answer: 'Without g the tester runs a single search and reports only the first match position. Add g to list every match with its capture groups.',
        },
        {
          question: 'Can I use the replacement field with $1 references?',
          answer: 'Yes. Anything in Optional replacement string runs through the standard JavaScript replacement, so $1 inserts the first group and $& repeats the whole match in the preview.',
        },
        {
          question: 'Why did my flags change after running?',
          answer: 'Only the letters g, i, m, s, u, y, and d are kept; anything else is stripped before the pattern compiles, and an empty pattern asks you to enter one first.',
        },
      ],
      relatedSlugs: ['regex-match-extractor', 'regex-escape', 'regex-splitter'],
    },
  },
};

export default editorial;
