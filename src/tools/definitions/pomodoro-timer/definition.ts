import { defineTool } from '../../types';

export default defineTool({
  slug: 'pomodoro-timer',
  category: 'utilities',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Pomodoro Timer',
      description: 'Time a focus session followed by a break. Start with 25 minutes of work and 5 minutes of rest.',
      searchTerms: ['pomodoro timer', 'pomodoro timer'],
      processingNote: 'Keep this tab open to hear the transition between work and rest.',
      limitations: [],
      instructions: [
        'Enter the length of each period in minutes.',
        'Select Start Timer to begin the focus period.',
        'The break starts automatically after the first tone. Start another session when the break ends.',
      ],
    },
  },
});
