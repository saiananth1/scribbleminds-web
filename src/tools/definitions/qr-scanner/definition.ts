import { defineTool } from '../../types';

export default defineTool({
  slug: 'qr-scanner',
  category: 'utilities',
  workflow: 'custom',
  copy: {
    en: {
      title: 'QR Scanner',
      description: 'QR Code Scanner — Read QR codes from images, screenshots or your camera.',
      searchTerms: ['qr scanner', 'qr scanner'],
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
