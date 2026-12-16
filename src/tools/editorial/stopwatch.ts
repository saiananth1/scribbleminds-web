import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Online Stopwatch — Tenths of a Second & Laps',
      description: 'Measure elapsed time to a tenth of a second with cumulative lap logging, pause and resume controls, and one-click reset.',
    },
    marketing: {
      subtitle: 'Start a tenth-of-a-second clock, log cumulative lap timestamps at any checkpoint, and pause or resume without losing elapsed time.',
      howToHeading: 'Time intervals and record laps',
      howToSteps: [
        'Select Open Stopwatch to launch the clock workspace at 00:00.0.',
        'Select Start to count upward, then select Lap at each checkpoint to log a timestamp.',
        'Select Pause to hold elapsed time, Start to resume, or Reset to clear the clock and laps.',
      ],
      features: [
        {
          icon: 'zap',
          title: 'Cumulative lap timestamps',
          body: 'Each press of Lap logs the running total since Start to a tenth of a second, even while the clock is paused.',
        },
        {
          icon: 'check',
          title: 'True pause and resume',
          body: 'Pausing stores accumulated milliseconds so pressing Start again continues from the exact tenth where you stopped.',
        },
      ],
      faqsHeading: 'Stopwatch questions',
      faqs: [
        {
          question: 'Do laps record split intervals or cumulative time?',
          answer: 'Each lap records cumulative elapsed time since you first pressed Start. For example, if Lap 1 shows 00:35.0 and Lap 2 shows 01:20.0, the second segment took 45.0 seconds.',
        },
        {
          question: 'How are timings over 60 minutes displayed?',
          answer: 'The stopwatch formats time as MM:SS.t without an hours column, so minutes continue incrementing past 59—for example, 65 minutes displays as 65:00.0.',
        },
        {
          question: 'Can I export or keep my lap list after Reset?',
          answer: 'No file export or storage is built in, and clicking Reset or reloading the tab clears all laps immediately. Copy the visible list text before resetting if you need a record.',
        },
      ],
      relatedSlugs: ['timer', 'pomodoro-timer', 'duration-calculator'],
    },
  },
};

export default editorial;
