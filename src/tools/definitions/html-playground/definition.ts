import { defineTool } from '../../types';

export default defineTool({
  slug: 'html-playground',
  category: 'developer',
  workflow: 'custom',
  copy: {
    en: {
      title: 'HTML / CSS / JS Playground',
      description: 'Edit HTML and see the rendered page in a sandboxed preview.',
      searchTerms: ['html playground', 'html / css / js playground'],
      processingNote: 'The preview can load external resources referenced by your code.',
      limitations: [],
      instructions: [
        'Replace the sample HTML with your markup.',
        'The preview updates as you type. Select Run Preview to reload it immediately.',
        'Use Download HTML to save the current source.',
      ],
    },
  },
});
