import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Weight Converter — Kilograms, Pounds & Ounces',
      description: 'Convert weight across milligrams, grams, kilograms, metric tons, ounces, and pounds with a full six-unit table.',
    },
    marketing: {
      subtitle: 'Enter one weight to read milligrams through metric tons plus ounces and pounds side by side in a single table.',
      howToHeading: 'Convert a weight across metric and imperial',
      howToSteps: [
        'Enter the amount in Weight.',
        'Select Convert Weight to open the workspace and reveal From and To.',
        'Pick source and target units in From and To, then select Convert Weight again to read every equivalent.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Six-unit weight comparison table',
          body: 'Lists mg through t plus oz and lb for one entry, so 1 kg reads as 1,000 g, 35.273962 oz, and 2.204623 lb at once.',
        },
        {
          icon: 'info',
          title: 'Avoirdupois pound and ounce factors',
          body: 'Uses 0.45359237 kg per pound and 0.0283495231 kg per ounce, so 1 lb reads 453.59237 g with six-decimal rounding.',
        },
        {
          icon: 'check',
          title: 'Milligrams to metric tons in one run',
          body: 'Covers six orders of magnitude, so laboratory milligrams and freight metric tons convert through the same table.',
        },
      ],
      faqsHeading: 'Weight & Mass Converter questions',
      faqs: [
        {
          question: 'How many grams are in a pound?',
          answer: '453.59237 g. The converter multiplies pounds by 0.45359237 kg, so 1 lb reads 453.59237 g and 2.204623 lb reads back as 1 kg.',
        },
        {
          question: 'Does this cover stones or short tons?',
          answer: 'No. The six units are mg, g, kg, metric tons, oz, and lb. Stones and US short tons are not listed, so convert those through pounds first.',
        },
        {
          question: 'What happens with an empty or negative weight?',
          answer: 'Clearing Weight counts as 0 and every row shows 0. Negative entries convert as negatives, since the field sets no minimum.',
        },
      ],
      relatedSlugs: ['unit-converter', 'volume-converter', 'bmi-calculator'],
    },
  },
};

export default editorial;
