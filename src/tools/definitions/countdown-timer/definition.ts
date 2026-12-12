import { defineTool } from '../../types';

export default defineTool({
  slug: 'countdown-timer',
  category: 'utilities',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Countdown',
      description: 'Live countdown to (or time since) any date.',
      searchTerms: ['countdown timer', 'countdown'],
      processingNote: 'Runs 100% locally in your browser — zero bytes uploaded.',
      limitations: ['Runs entirely in your browser tab. Camera, microphone, and screen access are only ever requested when you press the start button.'],
      instructions: [
        'Press the start button and grant any browser permission prompt.',
        'Use the on-screen controls to work with the tool.',
        'Your media and output never leave this device.',
      ],
    },
  },
});
