import { defineTool } from '../../types';

export default defineTool({
  slug: 'keyboard-tester',
  category: 'developer',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Keyboard Inspector',
      description: 'See key, code and modifiers for any keypress, plus app shortcuts.',
      searchTerms: ['keyboard tester', 'keyboard inspector'],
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
