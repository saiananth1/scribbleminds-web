import { defineTool } from '../../types';

export default defineTool({
  slug: 'screen-recorder',
  category: 'media',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Screen Recorder',
      description: 'Record a browser tab, a window or your screen and download the video.',
      searchTerms: ['screen recorder', 'screen recorder'],
      processingNote: 'Only the source you select in the browser prompt is captured.',
      limitations: [],
      instructions: [
        'Choose Start Recording and select the screen, tab or window.',
        'Include audio if the browser offers it for your selected source.',
        'Select Stop, review the recording and download it.',
      ],
    },
  },
});
