import { defineTool } from '../../types';

export default defineTool({
  slug: 'pdf-presentation',
  category: 'pdf',
  workflow: 'custom',
  copy: {
    en: {
      title: 'PDF Presentation',
      description: 'Present a PDF one page at a time using the keyboard or onscreen controls.',
      searchTerms: ['pdf presentation', 'pdf presentation'],
      processingNote: 'PDF pages render on your device.',
      limitations: ['Presentations can contain up to 500 pages. Fullscreen availability depends on the browser.'],
      instructions: [
        'Choose a PDF and check the first slide.',
        'Select Present Fullscreen. Use the arrow keys to move between slides.',
        'Press Escape to return to the page.',
      ],
    },
  },
});
