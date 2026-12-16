import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Duration Calculator — Elapsed Days & Hours',
      description: 'Measure the exact elapsed time between two date-time timestamps in days, hours, minutes, and seconds, including ISO offsets across time zones.',
    },
    marketing: {
      subtitle: 'Enter a start and end date-time string to compute elapsed days, hours, minutes, and total seconds between two moments.',
      howToHeading: 'Measure elapsed time between timestamps',
      howToSteps: [
        'Enter a date-time string in Start, such as 2026-06-10T08:15:00.',
        'Enter a date-time string in End.',
        'Select Duration Calculator to read the d/h/m/s breakdown and total hours, minutes, and seconds.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Full timestamp and offset parsing',
          body: 'Accepts ISO date-times, date-only strings, and explicit UTC offsets like Z or +02:00 via Date.parse, honoring exact offset differences.',
        },
        {
          icon: 'info',
          title: 'Absolute gap rounded down to seconds',
          body: 'Measures the absolute span so swapped entries match, drops leftover milliseconds via floor division, and rounds Hours (total) to two decimals.',
        },
        {
          icon: 'file-text',
          title: 'Echoed local timestamps and totals',
          body: 'Displays parsed Start and End times in your browser locale alongside cumulative hours, minutes, and seconds.',
        },
      ],
      faqsHeading: 'Duration Calculator questions',
      faqs: [
        {
          question: 'Why can I not enter a duration like 1h 30m in Start or End?',
          answer: 'Both Start and End expect parseable calendar timestamps such as 2026-06-10T08:15:00, not relative durations. Unparseable or blank values stop with Enter both start and end date/times. Use Time Calculator to add or subtract clock durations.',
        },
        {
          question: 'How are time zones and daylight-saving changes handled?',
          answer: 'Add explicit offsets like Z or -05:00 and -04:00 to measure true elapsed time across zones or clock shifts. For example, 2026-03-08T01:00:00-05:00 to 2026-03-08T04:00:00-04:00 outputs 0d 2h 0m 0s.',
        },
        {
          question: 'Does swapping Start and End give a negative duration?',
          answer: 'No. The Start and End table rows echo your entered order, while Days, Hours, Minutes, and Seconds always report the positive absolute gap.',
        },
      ],
      relatedSlugs: ['time-calculator', 'date-difference', 'timezone-converter'],
    },
  },
};

export default editorial;
