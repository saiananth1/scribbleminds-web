import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Length Converter — Meters, Feet, Miles & More',
      description: 'Convert length across millimetres, centimetres, metres, kilometres, inches, feet, yards, and miles with a full eight-unit table.',
    },
    marketing: {
      subtitle: 'Enter a length once to read its value in all eight units, from millimetres to miles, in a single comparison table.',
      howToHeading: 'Convert a length across all units',
      howToSteps: [
        'Enter the measurement in Value.',
        'Select Convert Units to open the workspace and reveal From and To.',
        'Pick source and target units in From and To, then select Convert Units again to read every equivalent.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Eight-unit comparison table',
          body: 'Shows millimetres through miles for one entry, so 1 m reads as 100 cm, 3.28084 ft, and 1.093613 yd without retyping.',
        },
        {
          icon: 'info',
          title: 'Exact inch and mile factors',
          body: 'Uses 25.4 mm per inch and 1,609.344 m per mile, so 25.4 mm converts to exactly 1 in and 1 mi to 1.609344 km.',
        },
        {
          icon: 'check',
          title: 'Zero, negative, and same-unit entries',
          body: 'Clearing Value counts as 0, negatives convert as negatives, and matching From and To returns the entry unchanged.',
        },
      ],
      faqsHeading: 'Length & Unit Converter questions',
      faqs: [
        {
          question: 'What happens when From and To hold the same unit?',
          answer: 'The value returns unchanged. Entering 2.5 with m in both menus reads 2.5 in every row of the table.',
        },
        {
          question: 'Why does clearing the Value field show zeros?',
          answer: 'An empty number field arrives as null and the converter reads it as 0, so the result line and every row show 0 rather than an error.',
        },
        {
          question: 'How many decimals does each row show?',
          answer: 'Every figure rounds to six decimals, so 1 m reads 39.370079 in, 3.28084 ft, and 0.000621 mi on the same table.',
        },
      ],
      relatedSlugs: ['weight-converter', 'temperature-converter', 'speed-converter'],
    },
  },
};

export default editorial;
