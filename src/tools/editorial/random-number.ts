import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Generate Random Numbers in Any Range',
      description:
        'Set Minimum, Maximum, and Quantity to draw uniform random integers for raffles, games, or sampling. Each value in the range has an equal chance.',
    },
    marketing: {
      subtitle:
        'Draw fair random integers between any two bounds for raffles, classroom picks, games, and quick sampling.',
      howToHeading: 'Draw random integers',
      howToSteps: [
        'Enter the lowest value in Minimum and the highest value in Maximum; either order works because the smaller bound is used first.',
        'Set Quantity to how many integers you want drawn.',
        'Select Generate Numbers and copy the comma-separated list from the result.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Swapped bounds still work',
          body: 'Enter the larger value first if you like. The tool orders the two bounds before drawing.',
        },
        {
          icon: 'zap',
          title: 'Fresh draw every run',
          body: 'Each run draws again with equal odds for every value. Re-run for new numbers without changing settings.',
        },
        {
          icon: 'check',
          title: 'Whole numbers, endpoints included',
          body: 'Fractional entries are truncated to whole numbers, and both bounds can appear in the result.',
        },
      ],
      faqsHeading: 'Random number questions',
      faqs: [
        {
          question: 'What happens if Minimum is larger than Maximum?',
          answer:
            'The tool uses the smaller of the two as the lower bound and the larger as the upper bound. You get the same range either way, so there is nothing to fix.',
        },
        {
          question: 'Can I draw more than one number at a time?',
          answer:
            'Yes. Set Quantity to the number of draws you want, and the result lists them separated by commas. Quantity accepts values from 1 to 200.',
        },
        {
          question: 'Are the endpoints included in the draw?',
          answer:
            'Yes. Both Minimum and Maximum can appear in the result, and every integer between them has the same chance on each draw.',
        },
        {
          question: 'What happens if I enter decimals?',
          answer:
            'Entries are truncated toward zero to whole numbers before the draw. Fractional bounds therefore behave like the whole numbers they truncate to.',
        },
      ],
      relatedSlugs: ['dice-roller', 'random-picker', 'random-color'],
    },
  },
};

export default editorial;
