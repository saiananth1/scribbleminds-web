import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'URL Slug Generator — Clean Hyphen & Snake Slugs',
      description: 'Convert titles with accents or punctuation into lowercase URL slugs using hyphen or underscore separators in one step.',
    },
    marketing: {
      subtitle: 'Turn messy page titles and headings into predictable lowercase URL paths with either hyphens or underscores.',
      howToHeading: 'Generate a clean URL slug',
      howToSteps: [
        'Type or paste a single heading into Title or text.',
        'Select Generate Slug, then pick Hyphen (-) or Underscore (_) under Separator.',
        'Review the lowercase output and select Copy output.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Accented Latin letters normalized',
          body: 'Decomposes characters like é, ñ, and ü via NFKD and strips combining marks into plain ASCII letters automatically.',
        },
        {
          icon: 'sliders',
          title: 'Hyphen or underscore separators',
          body: 'Replaces punctuation and space runs with a single chosen separator and trims leading or trailing separator characters.',
        },
      ],
      faqsHeading: 'URL Slug Generator questions',
      faqs: [
        {
          question: 'Why did an apostrophe or ampersand turn into a separator or disappear?',
          answer: 'Every run of characters outside lowercase ASCII letters a–z and digits 0–9 becomes a single separator, and leading or trailing separators are stripped. That turns “What’s New & Hot!” into “what-s-new-hot” rather than “whats-new-and-hot”.',
        },
        {
          question: 'How are accented characters, special letters like ß, and non-Latin scripts handled?',
          answer: 'Accented Latin characters such as é, ü, and ç decompose under Unicode NFKD into plain ASCII letters. Characters that do not decompose to ASCII—including ß, ø, emoji, or Cyrillic and CJK text—are treated as non-ASCII gaps and replaced by separators or trimmed.',
        },
        {
          question: 'Can I generate separate slugs for multiple titles at once?',
          answer: 'No. Line breaks are replaced like any other separator, so pasting five titles on five lines produces one long combined slug. Paste and copy one heading at a time.',
        },
        {
          question: 'Should I pick Hyphen (-) or Underscore (_) for a URL path?',
          answer: 'Pick Hyphen (-) for public web URLs, blog posts, and Markdown anchor links, and pick Underscore (_) only when matching database keys, file naming conventions, or legacy endpoints.',
        },
      ],
      relatedSlugs: ['case-converter', 'path-case', 'url-cleaner'],
    },
  },
};

export default editorial;
