import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Countdown Timer — Minutes, Seconds & Alarm',
      description: 'Count down any minutes and seconds up to 999:59 with a live clock, two-tone alarm, pause, and reset directly in this tab.',
    },
    marketing: {
      subtitle: 'Enter minutes and seconds to start a live countdown with ceiling-rounded second ticks and a finish alarm tone.',
      howToHeading: 'Set and run a countdown',
      howToSteps: [
        'Enter Minutes (0 to 999) and Seconds (0 to 59), then select Open Countdown Timer if needed.',
        'Select Start Timer to count down toward 00:00 and hear the two-tone finish beep.',
        'Select Pause to freeze the display or Reset to clear back to 00:00.0.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Up to 16 hours 39 minutes',
          body: 'Accepts 0 to 999 minutes and 0 to 59 seconds, switching from MM:SS to H:MM:SS automatically at 60 minutes.',
        },
        {
          icon: 'info',
          title: 'Ceiling-rounded second ticks',
          body: 'Recomputes remaining milliseconds against the finish instant each frame so 00:01 holds until time expires.',
        },
      ],
      faqsHeading: 'Countdown Timer questions',
      faqs: [
        {
          question: 'Why does Start Timer restart from the beginning after Pause?',
          answer: 'Once paused, the timer is no longer running, so clicking Start Timer reads the Minutes and Seconds inputs again and restarts the full entered duration rather than resuming the frozen remainder.',
        },
        {
          question: 'What happens if Minutes or Seconds are left blank or zero?',
          answer: 'A blank field counts as zero, so empty Minutes with 30 Seconds runs a 30-second countdown. If both fields are zero or blank, the status displays Set a duration first.',
        },
        {
          question: 'Why does 00:01 stay visible for a full second before finishing?',
          answer: 'The display rounds remaining milliseconds up to the next whole second, so 00:01 remains visible until the countdown reaches zero and sounds the two 880 Hz finish tones.',
        },
      ],
      relatedSlugs: ['stopwatch', 'pomodoro-timer', 'countdown-timer'],
    },
  },
};

export default editorial;
