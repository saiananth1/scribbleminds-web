import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'URL Slug Generator — Hyphen or Underscore',
      description: 'Turn headings with accents or punctuation into lowercase URL slugs with hyphens or underscores, ready to paste as permalinks.',
    },
    marketing: {
      subtitle: 'Turn a heading into a lowercase permalink slug, with accents stripped and words joined by your chosen separator.',
      howToHeading: 'Generate a clean URL slug',
      howToSteps: [
        'Type or paste a heading into Title or text.',
        'Pick Hyphen (-) for conventional URLs or Underscore (_) under Separator.',
        'Select Generate Slug and copy the lowercase slug.',
      ],
      features: [
        {
          icon: 'globe',
          title: 'Accents and punctuation normalized',
          body: 'Café au lait becomes cafe-au-lait: diacritics strip away, capitals lower, and every run of symbols collapses into one separator.',
        },
        {
          icon: 'sliders',
          title: 'Hyphen or underscore joining',
          body: 'Choose Hyphen (-) for conventional permalinks or Underscore (_) for snake-style paths; existing separators convert to your pick.',
        },
      ],
      faqsHeading: 'URL Slug Generator questions',
      faqs: [
        {
          question: 'What happens to an input of only symbols?',
          answer: 'Runs of non-letters collapse to separators and edge separators trim away, so !!! returns an empty slug. Add at least one letter or digit before generating.',
        },
        {
          question: 'Do underscores in my title survive hyphen mode?',
          answer: 'No. Every run of characters outside a–z and 0–9, including existing hyphens and underscores, becomes one instance of your chosen separator.',
        },
        {
          question: 'Are uppercase letters and accents preserved?',
          answer: 'No. Input lowercases fully and accent marks strip away, so Über Cool becomes uber-cool with hyphens or uber_cool with underscores.',
        },
      ],
      relatedSlugs: ['path-case', 'sentence-case', 'dot-case'],
    },
  },
};

export default editorial;
