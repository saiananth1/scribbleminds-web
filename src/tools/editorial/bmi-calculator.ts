import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'BMI Calculator — Weight Category & Ranges',
      description: 'Calculate Body Mass Index from kilograms and centimetres, check standard weight categories, and verify metric ranges on your device.',
    },
    marketing: {
      subtitle: 'Enter your weight in kilograms and height in centimetres to compute BMI to two decimal places and see its category band.',
      howToHeading: 'Calculate and read BMI',
      howToSteps: [
        'Enter Weight (kg), starting from 70.',
        'Select Calculate BMI, then adjust Height (cm) from 175 if needed.',
        'Read the one-decimal headline, the two-decimal BMI row, and the category.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Unrounded threshold classification',
          body: 'Compares the unrounded BMI against the 18.5, 25, and 30 cutoffs before rounding the headline to one decimal and the table row to two.',
        },
        {
          icon: 'info',
          title: 'Metric inputs with minimum clamps',
          body: 'Takes kilograms and centimetres directly; blank or out-of-range values clamp to 1 kg and 50 cm rather than rejecting the calculation.',
        },
      ],
      faqsHeading: 'BMI Calculator questions',
      faqs: [
        {
          question: 'Should I enter height in centimetres or metres?',
          answer: 'Enter height in centimetres, such as 175 rather than 1.75. Any number below 50, including 1.75 or a blank field, clamps up to 50 cm and skews the score.',
        },
        {
          question: 'Why can a BMI of 25.00 still show Normal range?',
          answer: 'Category bands are checked against the unrounded BMI before rounding for display. For example, 80.99 kg at 180 cm is 24.997, which prints as 25.00 but stays Normal range, while 81 kg gives 25.00 Overweight.',
        },
        {
          question: 'Does BMI measure body fat or muscle directly?',
          answer: 'No. BMI only divides weight in kilograms by height in metres squared, so it cannot separate muscle mass from fat or replace clinical health checks.',
        },
      ],
      relatedSlugs: ['calorie-calculator', 'weight-converter', 'unit-converter'],
    },
  },
};

export default editorial;
