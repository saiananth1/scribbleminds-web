import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Speed Converter — km/h, mph & Knots',
      description: 'Convert road, air, and sea speeds across m/s, km/h, mph, knots, and ft/s with all five equivalents in one table.',
    },
    marketing: {
      subtitle: 'Enter one speed to read metres per second through feet per second side by side, from speed limits to sailing knots.',
      howToHeading: 'Convert a speed across five units',
      howToSteps: [
        'Enter the pace in Speed.',
        'Select Convert Speed to open the workspace and reveal From and To.',
        'Pick units in From and To, then select Convert Speed again to read every equivalent.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Five-unit speed comparison table',
          body: 'Lists m/s, km/h, mph, knot, and ft/s for one entry, so 100 km/h reads as 27.7778 m/s, 62.1371 mph, and 53.9957 knot.',
        },
        {
          icon: 'info',
          title: 'Exact metric and mile factors',
          body: 'Uses exactly 3.6 km/h per m/s and 0.44704 m/s per mph, so 60 mph reads 96.5606 km/h with four-decimal rounding.',
        },
        {
          icon: 'globe',
          title: 'Knot and foot-per-second coverage',
          body: 'Covers sea and engineering speeds with 0.514444 m/s per knot and 0.3048 m/s per ft/s in the same table.',
        },
      ],
      faqsHeading: 'Speed Unit Converter questions',
      faqs: [
        {
          question: 'How many mph is 100 km/h?',
          answer: '62.1371 mph. The tool divides by 3.6 into metres per second and then by 0.44704, rounding the result to four decimals.',
        },
        {
          question: 'What is one knot in km/h?',
          answer: '1.852 km/h. A knot is 0.514444 m/s, which times 3.6 gives 1.851998, rounded to 1.852 in the table.',
        },
        {
          question: 'What happens with an empty Speed field?',
          answer: 'An empty field arrives as null and reads as 0, so the result line and every row show 0 rather than an error.',
        },
      ],
      relatedSlugs: ['unit-converter', 'pace-calculator', 'time-calculator'],
    },
  },
};

export default editorial;
