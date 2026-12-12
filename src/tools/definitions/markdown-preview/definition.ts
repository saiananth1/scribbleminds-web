import { defineTool } from '../../types';

export default defineTool({
  slug: 'markdown-preview',
  category: 'text',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Markdown Preview',
      description: 'Convert Markdown syntax into clean sanitized HTML ready to copy or export.',
      searchTerms: ['markdown preview', 'markdown preview'],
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
