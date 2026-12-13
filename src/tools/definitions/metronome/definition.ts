import { defineTool } from '../../types';

export default defineTool({
  slug: 'metronome',
  category: 'utilities',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Metronome',
      description: 'Practice at 30–240 beats per minute with an accent on the first beat of each bar.',
      searchTerms: ['metronome', 'metronome'],
      processingNote: 'The beat plays through your device speakers or headphones.',
      limitations: [],
      instructions: [
        'Set the tempo with the BPM slider and choose 1 to 12 beats per bar.',
        'Select Start Metronome and listen for the higher first beat.',
        'Pause before changing the settings, then start again to hear the new rhythm.',
      ],
    },
  },
});
