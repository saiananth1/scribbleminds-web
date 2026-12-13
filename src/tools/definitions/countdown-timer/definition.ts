import { defineTool } from '../../types';

export default defineTool({
  slug: 'countdown-timer',
  category: 'utilities',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Countdown',
      description: 'Count down to a future date and time in your local time zone.',
      searchTerms: ['countdown timer', 'countdown'],
      processingNote: 'The countdown uses the clock on this device.',
      limitations: [],
      instructions: [
        'Choose a future date and time under Ends at.',
        'Select Start Timer to see the remaining hours, minutes and seconds.',
        'Choose Reset to stop the clock before picking another date.',
      ],
    },
  },
});
