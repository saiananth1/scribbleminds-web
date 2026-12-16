import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Area Converter — Square Feet, Acres & More',
      description: 'Convert land and floor areas across square metres, square feet, hectares, acres, and square kilometres in one table.',
    },
    marketing: {
      subtitle: 'Enter one area to read square millimetres through acres side by side, from floor plans to farmland, in a single table.',
      howToHeading: 'Convert an area across seven units',
      howToSteps: [
        'Enter the measurement in Area.',
        'Select Convert Area to open the workspace and reveal From and To.',
        'Pick units in From and To, then select Convert Area again to read every equivalent.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Seven-unit area comparison table',
          body: 'Lists mm2 through km2 plus ft2 and acre for one entry, so 100 m2 reads as 1,000,000 cm2 and 0.024711 acre at once.',
        },
        {
          icon: 'info',
          title: 'Survey-accurate acre factor',
          body: 'Uses 4,046.8564224 m2 per acre, so 1 acre reads exactly 43,560 ft2 and 0.404686 ha on the same table.',
        },
        {
          icon: 'check',
          title: 'Six-decimal display rounding',
          body: 'Rows round to six decimals, so 1 ha reads 2.471054 acre and 1,500 ft2 reads 139.35456 m2 without trailing noise.',
        },
      ],
      faqsHeading: 'Area Converter questions',
      faqs: [
        {
          question: 'How many square feet are in one acre?',
          answer: '43,560. Entering 1 with acre and ft2 reads exactly 43,560 ft2, alongside 4,046.856422 m2 and 0.404686 ha.',
        },
        {
          question: 'Does this cover square inches or square miles?',
          answer: 'No. The seven units are mm2, cm2, m2, ha, km2, ft2, and acre. Square inches, square yards, and square miles are not listed.',
        },
        {
          question: 'What happens with an empty or negative area?',
          answer: 'Clearing Area counts as 0 and every row shows 0. Negative entries convert as negatives, since the field sets no minimum.',
        },
      ],
      relatedSlugs: ['unit-converter', 'volume-converter', 'aspect-ratio'],
    },
  },
};

export default editorial;
