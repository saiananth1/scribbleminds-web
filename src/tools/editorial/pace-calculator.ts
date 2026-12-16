import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Running Pace Calculator — min/km & Race Splits',
      description:
        'Turn any run distance and finish time into pace per kilometre, cruising speed, plus 5K and half-marathon projections for training.',
    },
    marketing: {
      subtitle:
        'Enter your distance and total minutes to see your kilometre pace, hourly speed, and projected finish times for popular race distances.',
      howToHeading: 'Calculate your running pace',
      howToSteps: [
        'Enter the route length in Distance (km).',
        'Enter the elapsed effort in Total time (minutes).',
        'Select Calculate Pace to read pace per kilometre, speed, and race projections.',
      ],
      features: [
        {
          icon: 'zap',
          title: 'Kilometre pace and hourly speed',
          body: 'Divides total minutes by distance, so a steady effort reads as minutes per kilometre beside kilometres per hour.',
        },
        {
          icon: 'trending',
          title: '5K and half-marathon projections',
          body: 'Extends your current pace to two popular race lengths, giving a target finish time to train toward.',
        },
      ],
      faqsHeading: 'Running Pace Calculator questions',
      faqs: [
        {
          question: 'What does the pace figure mean?',
          answer:
            'Minutes and seconds per kilometre. A result of 5:00 means each kilometre took five minutes on average across the run.',
        },
        {
          question: 'How are the race estimates worked out?',
          answer:
            'The tool multiplies your kilometre pace by the race length, so each projection assumes you hold the same pace throughout.',
        },
        {
          question: 'What happens with a very short distance?',
          answer:
            'Tiny distances are treated as a hundredth of a kilometre at minimum, so a near-zero entry still produces a pace instead of failing.',
        },
        {
          question: 'Can I enter miles instead of kilometres?',
          answer:
            'The fields and results are metric only. Convert miles to kilometres first, then enter the distance for a correct pace.',
        },
      ],
      relatedSlugs: ['speed-converter', 'time-calculator', 'unit-converter'],
    },
  },
};

export default editorial;
