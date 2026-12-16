import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Road Trip Fuel Cost — Liters & Total Price',
      description:
        'Estimate fuel liters and total trip cost from distance, consumption per 100 km, and local fuel price. Compare routes and cars before you drive.',
    },
    marketing: {
      subtitle:
        'Enter your trip distance, car consumption, and pump price to see exactly how much fuel the journey needs and what it will cost.',
      howToHeading: 'Cost a road trip in three entries',
      howToSteps: [
        'Enter the route length in Trip distance (km).',
        'Set your car usage in Consumption (L / 100km) and the pump rate in Fuel price ($ / L).',
        'Select Calculate Fuel Cost to read Fuel Needed (L) and Total Trip Cost.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Compare cars and routes quickly',
          body: 'Change Consumption (L / 100km) or Trip distance (km) to weigh a thirstier car against a longer route before committing.',
        },
        {
          icon: 'check',
          title: 'Zero-safe floors on edits',
          body: 'Blank distance and price fall back to zero while tiny consumption entries floor safely, so clearing a field never breaks the estimate.',
        },
        {
          icon: 'file-text',
          title: 'Two-row trip budget output',
          body: 'Reports Fuel Needed (L) and Total Trip Cost as two-decimal numbers you can copy into a travel budget.',
        },
      ],
      faqsHeading: 'Road trip fuel cost questions',
      faqs: [
        {
          question: 'How is the fuel estimate worked out?',
          answer:
            'The tool divides Trip distance (km) by 100 and multiplies by Consumption (L / 100km) to get litres needed. It then multiplies those litres by Fuel price ($ / L) for Total Trip Cost.',
        },
        {
          question: 'What happens if I clear the Consumption field?',
          answer:
            'The calculation floors consumption at 0.1 so the result stays defined instead of dropping to nothing. Re-enter your car figure to restore the true estimate.',
        },
        {
          question: 'How do I price a return journey?',
          answer:
            'Enter the full there-and-back distance in Trip distance (km). The tool treats it as one total, so both fuel and cost scale together.',
        },
        {
          question: 'Why does Total Trip Cost show two decimal places?',
          answer:
            'The cost row is rounded to cents so it drops straight into a travel budget. Fuel Needed (L) is also shown to two decimals for easy pump comparison.',
        },
      ],
      relatedSlugs: ['electricity-cost-calculator', 'pace-calculator', 'tip-calculator'],
    },
  },
};

export default editorial;
