import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Working Days Calculator — Mon–Fri Business Days',
      description: 'Count Monday–Friday business days and weekend days between two dates with both endpoints included, plus total calendar days and weeks.',
    },
    marketing: {
      subtitle: 'Pick a start and end date to count inclusive Monday–Friday workdays alongside weekend days, calendar days, and weeks.',
      howToHeading: 'Count business days in a range',
      howToSteps: [
        'Pick a Start date and End date.',
        'Select Count Working Days.',
        'Read Working days (Mon–Fri, inclusive), Weekend days, Calendar days, and Weeks.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Inclusive Monday–Friday count',
          body: 'Includes both Start date and End date when tallying weekdays and Saturdays or Sundays, so a single Monday returns 1 working day.',
        },
        {
          icon: 'sliders',
          title: 'Order-independent date sorting',
          body: 'Places the earlier UTC date first automatically if Start date is after End date, avoiding negative weekday totals.',
        },
        {
          icon: 'info',
          title: 'Pure Mon–Fri schedule without holidays',
          body: 'Counts every Monday through Friday equally without subtracting country-specific public holidays, so subtract local holidays manually when needed.',
        },
      ],
      faqsHeading: 'Working Days Calculator questions',
      faqs: [
        {
          question: 'Are both Start date and End date included in Working days?',
          answer: 'Yes. The weekday and weekend loop includes every date from Start date through End date, so Monday 2025-01-06 to Monday 2025-01-20 counts 11 working days and 4 weekend days across 14 calendar days.',
        },
        {
          question: 'Does Working Days Calculator exclude bank or public holidays?',
          answer: 'No. It treats every Monday through Friday as a working day and Saturday and Sunday as weekend days. If your period includes public holidays, subtract them from the Working days row.',
        },
        {
          question: 'Why does Calendar days show 0 when Start date and End date match?',
          answer: 'Calendar days measures the gap between dates (0 for identical dates), while Working days counts inclusive calendar dates in the span—returning 1 if that single date is Mon–Fri, or 0 if it is a weekend.',
        },
      ],
      relatedSlugs: ['date-difference', 'add-days', 'duration-calculator'],
    },
  },
};

export default editorial;
