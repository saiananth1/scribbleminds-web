import { defineTool } from '../../types';

export default defineTool({
  slug: 'screen-recorder',
  category: 'media',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Screen Recorder',
      description: 'Record your screen, a window or a tab, with mic and system audio.',
      searchTerms: ['screen recorder', 'screen recorder'],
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
