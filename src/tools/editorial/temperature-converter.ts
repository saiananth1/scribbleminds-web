import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Temperature Converter — Celsius & Fahrenheit',
      description: 'Convert any temperature across Celsius, Fahrenheit, and Kelvin scales and read all three values together side by side.',
    },
    marketing: {
      subtitle: 'Type a temperature once and read its Celsius, Fahrenheit, and Kelvin values together without picking a target scale.',
      howToHeading: 'Read one temperature in all three scales',
      howToSteps: [
        'Enter the degrees in Temperature.',
        'Choose the starting scale in Input scale: Celsius (°C), Fahrenheit (°F), or Kelvin (K).',
        'Select Convert Temperature to read Celsius, Fahrenheit, and Kelvin together in one table.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'No target scale to pick',
          body: 'Every run returns Celsius, Fahrenheit, and Kelvin together, so one entry answers all three readings at once.',
        },
        {
          icon: 'info',
          title: 'Four-decimal table rows',
          body: 'Table rows carry four decimals while the headline rounds to two, so a body temperature of 98.6 °F reads exactly 37 °C.',
        },
        {
          icon: 'check',
          title: 'Linear conversion with no floor',
          body: 'Values convert linearly with no lower clamp, so 0 K reads −273.15 °C and entries below absolute zero still compute.',
        },
      ],
      faqsHeading: 'Temperature Converter questions',
      faqs: [
        {
          question: 'Where do Celsius and Fahrenheit meet?',
          answer: 'At −40. Entering −40 from either scale reads −40 on the other, the single point where both scales agree.',
        },
        {
          question: 'How do I enter a below-zero temperature?',
          answer: 'Type the minus sign directly, such as −10. Negatives convert linearly with no minimum, so −10 °C reads 14 °F and 263.15 K.',
        },
        {
          question: 'Why does the headline differ slightly from the table?',
          answer: 'The headline rounds each scale to two decimals while table rows keep four, so fine differences stay visible in the rows.',
        },
      ],
      relatedSlugs: ['unit-converter', 'weight-converter', 'volume-converter'],
    },
  },
};

export default editorial;
