import { defineTool } from '../../types';

export default defineTool({
  slug: 'stopwatch',
  category: 'utilities',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Stopwatch',
      description: 'Time an activity and record each lap to a tenth of a second.',
      searchTerms: ['stopwatch', 'stopwatch'],
      processingNote: 'Lap times stay in this tab until you reset or reload.',
      limitations: [],
      instructions: [
        'Select Start, then Lap each time you reach a checkpoint.',
        'Use Pause to stop timing and Start to continue.',
        'Each lap shows total elapsed time. Reset clears the clock and the lap list.',
      ],
    },
  },
});
