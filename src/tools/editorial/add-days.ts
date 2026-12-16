import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Add or Subtract Days — Future & Past Dates',
      description: 'Add or subtract whole calendar days from any base date across month boundaries and leap years, returning the ISO date and UTC weekday.',
    },
    marketing: {
      subtitle: 'Start from any calendar date and add positive or negative days to get the resulting ISO date and weekday.',
      howToHeading: 'Shift a calendar date by days',
      howToSteps: [
        'Choose a Base date.',
        'Select Calculate Date, then enter positive or negative whole days in Days to add (+/-).',
        'Read the resulting ISO date and weekday.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Positive and negative day offsets',
          body: 'Supports both adding days forward and subtracting with negative integers like -10, starting from a default offset of 30.',
        },
        {
          icon: 'check',
          title: 'Leap-year and year-end rollover',
          body: 'Uses UTC calendar date math so offsets automatically cross month lengths, 29 February in leap years, and December-to-January year boundaries.',
        },
        {
          icon: 'info',
          title: 'Integer calendar-day counting',
          body: 'Truncates fractional inputs toward zero, treats a cleared Days to add (+/-) field as 0, and includes Saturdays and Sundays.',
        },
      ],
      faqsHeading: 'Add / Subtract Days questions',
      faqs: [
        {
          question: 'Does adding days skip weekends or public holidays?',
          answer: 'No. Every offset counts calendar days, so adding 1 day to Friday 2026-05-15 lands on Saturday 2026-05-16. To measure business days in a date span, use Working Days Calculator.',
        },
        {
          question: 'What happens if I leave Days to add (+/-) blank or type a decimal?',
          answer: 'A cleared days field evaluates as 0 and returns the Base date unchanged, while decimals truncate toward zero (so 10.9 adds 10 days). Leaving Base date empty stops with Select a valid start date.',
        },
        {
          question: 'How are leap years handled when shifting dates?',
          answer: 'UTC calendar arithmetic accounts for 29 February in leap years automatically—for example, 2024-02-28 plus 1 day lands on 2024-02-29 (Thu, 29 Feb 2024), whereas 2024-02-20 plus 15 days reaches 2024-03-06.',
        },
      ],
      relatedSlugs: ['date-difference', 'working-days', 'week-number'],
    },
  },
};

export default editorial;
