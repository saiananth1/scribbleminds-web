import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Time Calculator — Add Hours & Time Gaps',
      description: 'Add hours, minutes, and seconds to any clock time, subtract back from a deadline, or measure the gap between two times, with midnight wrap handled.',
    },
    marketing: {
      subtitle: 'Pick add, subtract, or difference, enter clock times and durations, and read the exact result instantly in your browser.',
      howToHeading: 'Add, subtract, or compare clock times',
      howToSteps: [
        'Choose add, subtract, or difference in Mode and type the clock time in Start, such as 09:30.',
        'Set the Hours, Minutes, and Seconds boxes, or type the second clock time in End for a gap.',
        'Select Time Calculator to read the result time or the hour-minute-second gap.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Three modes for clock arithmetic',
          body: 'Add a duration to a start time or subtract back from a deadline. Difference mode measures the absolute gap between two times.',
        },
        {
          icon: 'rotate',
          title: 'Midnight wrap without date math',
          body: 'Results past midnight roll into the next morning, and pre-dawn subtractions roll back, so night shifts stay simple.',
        },
        {
          icon: 'check',
          title: 'Gap answer in hours and totals',
          body: 'Difference mode reports hours, minutes, and seconds alongside total minutes for quick billing or scheduling math.',
        },
      ],
      faqsHeading: 'Time Calculator questions',
      faqs: [
        {
          question: 'What clock format do Start and End accept?',
          answer: 'Hours and minutes such as 09:30, with optional seconds like 09:30:45. Other text cannot parse, so keep entries numeric with colons.',
        },
        {
          question: 'What happens when adding crosses midnight?',
          answer: 'The result wraps to the morning clock time. A 23:00 start plus 2 hours reads 01:00:00 the next morning.',
        },
        {
          question: 'Does difference mode care which time comes first?',
          answer: 'No. The gap is absolute, so swapping Start and End reports the same hours, minutes, and seconds with the same total minutes.',
        },
        {
          question: 'What does the result show for add and subtract?',
          answer: 'A single clock time with hours, minutes, and seconds. Difference mode instead shows the gap plus a total-minutes row for quick conversion.',
        },
      ],
      relatedSlugs: ['duration-calculator', 'date-difference', 'timezone-converter'],
    },
  },
};

export default editorial;
