import { defineTool } from '../../types';

export default defineTool({
  slug: 'css-playground',
  category: 'developer',
  workflow: 'custom',
  copy: {
    en: {
      title: 'CSS Playground',
      description: 'Style a sample of HTML and inspect the result as you change the CSS.',
      searchTerms: ['css playground', 'css playground'],
      processingNote: 'External images and fonts in your code may make network requests.',
      limitations: [],
      instructions: [
        'Enter the markup in HTML and the matching selectors in CSS.',
        'Adjust your rules and check the live preview.',
        'Download HTML saves the styles and markup together.',
      ],
    },
  },
});
