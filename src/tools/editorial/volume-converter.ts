import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Volume Converter — Liters, Cups & Gallons',
      description: 'Convert cooking and fuel volumes across millilitres, litres, cubic metres, teaspoons, tablespoons, cups, and gallons.',
    },
    marketing: {
      subtitle: 'Enter one volume to read metric and US kitchen measures side by side, from teaspoons to gallons, in a single table.',
      howToHeading: 'Convert a volume across metric and kitchen units',
      howToSteps: [
        'Enter the amount in Volume.',
        'Select Convert Volume to open the workspace and reveal From and To.',
        'Pick units in From and To, then select Convert Volume again to read every equivalent.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Kitchen and metric in one table',
          body: 'Lists ml through m3 plus tsp, tbsp, cup, and gal for one entry, so 1 l reads as 1,000 ml, 4.226753 cup, and 0.264172 gal.',
        },
        {
          icon: 'info',
          title: 'US customary cup and gallon',
          body: 'Uses 236.588 ml per cup and 3.78541 l per gallon, so 1 gal reads 3.78541 l and 1 cup reads 236.588 ml.',
        },
        {
          icon: 'check',
          title: 'Empty and negative entries handled',
          body: 'Clearing Volume counts as 0 and negatives convert as negatives, since the field sets no minimum value.',
        },
      ],
      faqsHeading: 'Volume Converter questions',
      faqs: [
        {
          question: 'How many millilitres are in one US cup?',
          answer: '236.588 ml. Entering 1 with cup and ml reads 236.588, and the same run shows 16 tablespoons alongside 0.0625 gallons.',
        },
        {
          question: 'Are these US or imperial gallons?',
          answer: 'US gallons at 3.78541 l each. Imperial gallons near 4.546 l are not listed, so convert imperial measures through litres first.',
        },
        {
          question: 'Does this cover fluid ounces or pints?',
          answer: 'No. The seven units are ml, l, m3, tsp, tbsp, cup, and gal. Fluid ounces, pints, and quarts are not listed.',
        },
      ],
      relatedSlugs: ['unit-converter', 'weight-converter', 'area-converter'],
    },
  },
};

export default editorial;
