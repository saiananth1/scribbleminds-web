import { defineTool } from '../../types';

export default defineTool({
  slug: 'voice-recorder',
  category: 'media',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Voice Recorder',
      description: 'Record your microphone, play back the audio and download the recording.',
      searchTerms: ['voice recorder', 'voice recorder'],
      processingNote: 'Choose Start Recording to request microphone access.',
      limitations: [],
      instructions: [
        'Allow the browser to use your microphone when prompted.',
        'Select Stop to end the take, then play it back.',
        'Use Download recording to keep a copy. The audio format depends on your browser.',
      ],
    },
  },
});
