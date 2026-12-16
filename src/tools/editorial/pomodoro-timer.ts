import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Pomodoro Timer — Custom Focus & Break Cycles',
      description: 'Run a focus block followed automatically by a break with editable minute durations, audio transition cues, and one-click reset.',
    },
    marketing: {
      subtitle: 'Set custom focus and break lengths, run a timed work interval into an automatic rest period, and start the next cycle manually.',
      howToHeading: 'Run a focus and break session',
      howToSteps: [
        'Enter Focus minutes on the launch card or adjust Focus (min) and Break (min) inside the workspace.',
        'Select Start Timer to begin the focus countdown and listen for the transition chime into your break.',
        'Select Start Timer again after Time is up! to begin another cycle, or use Pause and Reset.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Flexible minute intervals',
          body: 'Defaults to 25 and 5 minutes, with Focus (min) supporting 1 to 180 minutes and Break (min) supporting 1 to 60 minutes.',
        },
        {
          icon: 'zap',
          title: 'Automatic break handoff',
          body: 'Switches from focus to break with an 880 Hz chime and plays a two-tone finish alert when the break hits zero.',
        },
      ],
      faqsHeading: 'Pomodoro Timer questions',
      faqs: [
        {
          question: 'Does the next focus session start automatically after a break?',
          answer: 'No. Each Start Timer press runs one focus period followed automatically by one break period, then stops at 00:00 with Time is up! so you start the next cycle when ready.',
        },
        {
          question: 'What happens if I press Start Timer after clicking Pause?',
          answer: 'Because pausing stops the active cycle, pressing Start Timer restarts a fresh Focus phase at the full Focus (min) duration rather than resuming mid-interval.',
        },
        {
          question: 'Why does entering 0 or leaving a duration blank still run?',
          answer: 'Empty or zero inputs fall back to the defaults of 25 minutes for Focus (min) and 5 minutes for Break (min), while values below 1 are clamped up to 1 minute.',
        },
      ],
      relatedSlugs: ['timer', 'stopwatch', 'metronome'],
    },
  },
};

export default editorial;
