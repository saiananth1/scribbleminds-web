import { defineTool } from '../../types';

export default defineTool({
  slug: 'timer',
  category: 'utilities',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Countdown Timer',
      description: 'Set a duration in minutes and seconds and hear a tone when time runs out.',
      searchTerms: ['timer', 'countdown timer'],
      processingNote: 'Keep this tab open and your sound on for the alarm.',
      limitations: [],
      instructions: [
        'Enter the minutes and seconds you need.',
        'Select Start Timer. Pause stops the countdown and Reset clears the clock.',
      ],
    },
  },
});
