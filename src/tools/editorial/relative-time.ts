import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Turn Dates into Natural Relative Time',
      description: 'Paste a date or Unix timestamp to get friendly past-or-future wording, from seconds for near moments up to days for distant ones.',
    },
    marketing: {
      subtitle: 'Turn any date or Unix timestamp into friendly wording that says how long ago it was or how soon it is coming.',
      howToHeading: 'Format a date as relative time',
      howToSteps: [
        'Enter a date or paste a Unix timestamp into Target date or Unix timestamp.',
        'Select Format Relative to phrase its distance from the current moment.',
        'Copy the friendly wording into your post, message, or note.',
      ],
      features: [
        {
          icon: 'arrow',
          title: 'Past and future wording in one field',
          body: 'A date last week reads as days ago while a date next week reads as days ahead, so one field covers both directions.',
        },
        {
          icon: 'text',
          title: 'Dates and Unix timestamps accepted',
          body: 'Paste a calendar date or a seconds or milliseconds timestamp and the tool interprets it against the current moment.',
        },
      ],
      faqsHeading: 'Relative time questions',
      faqs: [
        {
          question: 'What can I paste into the tool?',
          answer: 'A readable date or a Unix timestamp in seconds or milliseconds. The tool compares that moment with now and phrases the gap in plain words.',
        },
        {
          question: 'Why does a distant date still read in days?',
          answer: 'The tool keeps counting in days beyond the first day. A date months away reads as a large day count instead of months or years.',
        },
        {
          question: 'What shows for a moment just seconds away?',
          answer: 'Anything inside the current minute reads in seconds. The wording points backward for past moments and forward for future ones.',
        },
        {
          question: 'Does the same date give a new answer later?',
          answer: 'Yes. Each run measures from the current moment, so the wording for a fixed date shifts as time passes.',
        },
      ],
      relatedSlugs: ['iso-8601-formatter', 'date-difference', 'week-number'],
    },
  },
};

export default editorial;
