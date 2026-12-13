import { defineTool } from '../../types';

export default defineTool({
  slug: 'image-viewer',
  category: 'image',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Image Viewer',
      description: 'Browse images, compare details, and rotate or flip the view.',
      searchTerms: ['image viewer', 'image viewer'],
      processingNote: 'Viewing an image leaves the original file unchanged.',
      limitations: [],
      instructions: [
        'Choose one or more pictures or drop them into the viewer.',
        'Select a thumbnail or use Prev and Next to switch images.',
        'Use Zoom to inspect details, or rotate and flip the preview.',
      ],
    },
  },
});
