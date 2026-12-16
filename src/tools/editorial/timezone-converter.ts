import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Time Zone Converter — Compare 20 World Zones',
      description: 'Convert a YYYY-MM-DDTHH:mm moment between 20 world zones, from UTC and New York to Kolkata and Sydney, with a UTC row.',
    },
    marketing: {
      subtitle: 'Type one date and time, pick source and target zones from 20 world options, and read both local times plus UTC.',
      howToHeading: 'Compare one moment in two zones',
      howToSteps: [
        'Type a moment like 2026-06-15T14:30 in the text field.',
        'Choose the starting and target zones from the two zone menus.',
        'Select Time Zone Converter to read both local times plus the matching UTC row.',
      ],
      features: [
        {
          icon: 'globe',
          title: 'Twenty zones with DST built in',
          body: 'Covers UTC, New York, London, Kolkata, Tokyo, Sydney, and fourteen more, resolving daylight-saving offsets automatically.',
        },
        {
          icon: 'info',
          title: 'Strict moment format check',
          body: 'Reads YYYY-MM-DDTHH:mm with optional seconds. Anything else stops with Enter a date/time like 2026-06-15T14:30.',
        },
        {
          icon: 'check',
          title: 'Three-row answer with UTC anchor',
          body: 'Returns the source time, the target time, and the matching UTC instant, so invites anchor to one shared timestamp.',
        },
      ],
      faqsHeading: 'Time Zone Converter questions',
      faqs: [
        {
          question: 'Which date-time format does the moment need?',
          answer: 'Year-month-day with T and hours-minutes, such as 2026-06-15T14:30, plus optional seconds. Anything else stops with an error naming that exact pattern.',
        },
        {
          question: 'Does the converter handle daylight saving?',
          answer: 'Yes. Conversions use full IANA zone rules, so a July noon in New York and a January noon convert to different UTC instants.',
        },
        {
          question: 'How do I schedule across three cities?',
          answer: 'Convert once, keep the UTC row as the anchor, then convert from UTC to the third zone. For a quick glance at many cities, check World Clock instead.',
        },
      ],
      relatedSlugs: ['world-clock', 'time-calculator', 'date-difference'],
    },
  },
};

export default editorial;
