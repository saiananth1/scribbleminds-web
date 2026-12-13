import { defineTool } from '../../types';

export default defineTool({
  slug: 'webcam-recorder',
  category: 'media',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Webcam Recorder',
      description: 'Record a video with your camera and microphone and save it to your device.',
      searchTerms: ['webcam recorder', 'webcam recorder'],
      processingNote: 'The browser asks for camera and microphone access when recording starts.',
      limitations: [],
      instructions: [
        'Select Start Recording and allow both devices.',
        'Watch the preview and timer, then select Stop.',
        'Play the clip and download the recording before starting another take.',
      ],
    },
  },
});
