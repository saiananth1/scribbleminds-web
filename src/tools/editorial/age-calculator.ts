import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Age Calculator — Exact Years, Months & Days',
      description: 'Calculate exact chronological age in years, months, and days plus total days and weeks lived from a date of birth against today in UTC.',
    },
    marketing: {
      subtitle: 'Enter a date of birth to break down exact age in years, months, and days alongside cumulative days and weeks.',
      howToHeading: 'Calculate exact age from birth date',
      howToSteps: [
        'Pick or enter a Date of birth.',
        'Select Calculate Age.',
        'Read Exact Age in years, months, and days plus Total Days and Total Weeks.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Calendar-month borrowing rules',
          body: 'Subtracts UTC calendar years, months, and days first, borrowing the previous month’s actual day count when the birth day has not arrived.',
        },
        {
          icon: 'info',
          title: 'Cumulative days and whole weeks',
          body: 'Shows total elapsed days since midnight UTC on the birth date and whole weeks via floor division by seven, not remainder days.',
        },
        {
          icon: 'check',
          title: 'February 29 non-leap rollover',
          body: 'For a leap-day birth like 2000-02-29, the exact year completes on 1 March in non-leap years, reading 25y 11m 30d on 28 February.',
        },
      ],
      faqsHeading: 'Age Calculator questions',
      faqs: [
        {
          question: 'Does the calculator use my local time zone or UTC?',
          answer: 'It reads your birth date at midnight UTC and compares it against the current UTC date. Around midnight in your local time zone, the current UTC date may be one day ahead or behind your local calendar.',
        },
        {
          question: 'Can I calculate age as of a custom past or future date?',
          answer: 'No, Age Calculator always compares against today’s UTC date. To count the exact calendar days between two specific dates, use Date Difference Calculator instead.',
        },
        {
          question: 'How is a 29 February birthday handled in non-leap years?',
          answer: 'On 28 February 2026, someone born 2000-02-29 shows 25 years, 11 months, and 30 days because 29 February has not occurred; on 1 March 2026 it advances to 26 years, 0 months, 0 days.',
        },
      ],
      relatedSlugs: ['date-difference', 'add-days', 'working-days'],
    },
  },
};

export default editorial;
