import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'World Clock — Current Time in 14 Zones',
      description: 'See the current local time across UTC, New York, London, Dubai, Kolkata, Tokyo, Sydney, and more in one live table.',
    },
    marketing: {
      subtitle: 'Open one live table of current local times across 14 cities and zones, anchored to UTC for quick meeting checks.',
      howToHeading: 'Read the current time everywhere at once',
      howToSteps: [
        'Select World Clock to capture the current moment across all listed cities.',
        'Compare the Local time column, using the UTC row as the reference.',
        'Select World Clock again to refresh the times.',
      ],
      features: [
        {
          icon: 'globe',
          title: 'Fourteen zones in one table',
          body: 'Lists UTC, New York, Chicago, Los Angeles, London, Berlin, Cairo, Dubai, Karachi, Kolkata, Singapore, Tokyo, Sydney, and Auckland together.',
        },
        {
          icon: 'info',
          title: 'UTC-anchored reference row',
          body: 'The UTC row carries the reference note while the headline stamps the exact captured instant in ISO form.',
        },
        {
          icon: 'check',
          title: 'One-click refresh with no setup',
          body: 'There are no fields to fill and no cities to add. Selecting World Clock again re-captures the current moment.',
        },
      ],
      faqsHeading: 'World Clock questions',
      faqs: [
        {
          question: 'Can I add or remove cities?',
          answer: 'No. The table always shows the same 14 zones. To compare any other pair from the wider list of 20 zones, use Time Zone Converter instead.',
        },
        {
          question: 'How current is each reading?',
          answer: 'Each run stamps the headline with the captured ISO instant. Select World Clock again whenever you need a fresh reading.',
        },
        {
          question: 'Does it account for daylight saving?',
          answer: 'Yes. Local times render through full IANA zone rules, so London and New York shift with their daylight-saving calendars automatically.',
        },
      ],
      relatedSlugs: ['timezone-converter', 'time-calculator', 'date-difference'],
    },
  },
};

export default editorial;
