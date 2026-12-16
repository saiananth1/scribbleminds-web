import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Date Difference — Days, Weeks & Weekdays',
      description: 'Count exact UTC calendar days, decimal weeks, and inclusive Monday–Friday working and weekend days between any two dates.',
    },
    marketing: {
      subtitle: 'Pick a start date and end date to compare exact calendar days, two-decimal weeks, and inclusive weekday and weekend counts.',
      howToHeading: 'Compare two calendar dates',
      howToSteps: [
        'Choose a Start date and End date.',
        'Select Compare Dates.',
        'Review Calendar days, Weeks, Working days (Mon–Fri, inclusive), and Weekend days.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Auto-sorted UTC midnight math',
          body: 'Parses both dates at midnight UTC and sorts the earlier date first, preventing negative counts and daylight-saving hour drift.',
        },
        {
          icon: 'info',
          title: 'Exclusive span vs. inclusive weekdays',
          body: 'Calendar days measure the gap between dates, while Working days and Weekend days count both endpoints inclusively and total Calendar days plus one.',
        },
        {
          icon: 'check',
          title: 'Leap days counted automatically',
          body: 'Includes 29 February automatically in leap years, so 2024-01-01 to 2025-01-01 returns 366 calendar days instead of 365.',
        },
      ],
      faqsHeading: 'Date Difference Calculator questions',
      faqs: [
        {
          question: 'Why do Working days and Weekend days add up to one more than Calendar days?',
          answer: 'Calendar days count the elapsed nights between Start date and End date (for example, 0 on the same date), whereas Working days and Weekend days count both endpoints inclusively—making a same-Monday check 0 calendar days and 1 working day.',
        },
        {
          question: 'What happens if End date is earlier than Start date?',
          answer: 'The calculator quietly swaps the dates internally so the earlier date comes first, returning the exact same positive counts without an error.',
        },
        {
          question: 'Does it exclude public holidays or count time of day?',
          answer: 'No. Working days count Monday through Friday only without a regional holiday list, and dates use midnight UTC without hours or minutes.',
        },
      ],
      relatedSlugs: ['working-days', 'duration-calculator', 'add-days'],
    },
  },
};

export default editorial;
