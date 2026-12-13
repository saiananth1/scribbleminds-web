import { defineTool } from '../../types';

export default defineTool({
  slug: 'webcam-photo',
  category: 'image',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Webcam Photo',
      description: 'Take a photo with your camera and save it as a PNG.',
      searchTerms: ['webcam photo', 'webcam photo'],
      processingNote: 'Camera access is requested when you open the camera or take a photo.',
      limitations: [],
      instructions: [
        'Use Open Camera to check the framing.',
        'Choose an optional three- or five-second countdown and select Take Photo.',
        'Download the PNG before taking another photo.',
      ],
    },
  },
});
