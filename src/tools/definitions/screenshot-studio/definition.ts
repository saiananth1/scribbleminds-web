import { defineTool } from '../../types';

export default defineTool({
  slug: 'screenshot-studio',
  category: 'image',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Screenshot Studio',
      description: 'Capture a tab, window or screen as a PNG image.',
      searchTerms: ['screenshot studio', 'screenshot studio'],
      processingNote: 'You choose what to share in the browser prompt.',
      limitations: [],
      instructions: [
        'Select Capture Screen and choose a source.',
        'Review the captured image, then select Download PNG or Copy Image.',
        'Select Stop Sharing when you finish.',
      ],
    },
  },
});
