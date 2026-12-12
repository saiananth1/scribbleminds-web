import { defineTool } from '../../types';

export default defineTool({
  slug: 'http-client',
  category: 'developer',
  workflow: 'custom',
  copy: {
    en: {
      title: 'HTTP Client',
      description: 'Send GET, POST, PUT, PATCH and DELETE requests from your browser.',
      searchTerms: ['http client', 'http client'],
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
