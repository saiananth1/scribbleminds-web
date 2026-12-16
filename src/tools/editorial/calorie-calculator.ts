import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Calorie Calculator (TDEE) — BMR & Macros',
      description: 'Estimate Mifflin-St Jeor BMR, maintenance TDEE, cutting and bulking calorie targets, and a 30% protein gram reference from metric inputs.',
    },
    marketing: {
      subtitle: 'Calculate resting BMR and daily maintenance calories from your age, sex, kilograms, centimetres, and an activity multiplier.',
      howToHeading: 'Estimate your daily calorie needs',
      howToSteps: [
        'Enter Age (years) and select Calorie Calculator (TDEE) to open the remaining inputs.',
        'Set Sex, Weight (kg), Height in centimetres, and Activity factor between 1 and 1.9.',
        'Review BMR (Mifflin-St Jeor), TDEE (maintenance), Cutting (−500), Bulking (+300), and Protein.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Mifflin-St Jeor formula with sex offset',
          body: 'Computes BMR with +5 for male or −161 for female, then multiplies unrounded BMR by your activity factor before rounding to whole kcal.',
        },
        {
          icon: 'zap',
          title: 'Maintenance, deficit, surplus, and protein',
          body: 'Outputs TDEE alongside fixed −500 kcal cutting, +300 kcal bulking, and 30%-of-TDEE protein grams divided at 4 kcal per gram.',
        },
        {
          icon: 'info',
          title: 'Clamped metric and multiplier inputs',
          body: 'Reads Height as centimetres even though the label omits units, floors age, weight, and height at 1, and clamps Activity factor to 1–1.9.',
        },
      ],
      faqsHeading: 'Calorie Calculator (TDEE) questions',
      faqs: [
        {
          question: 'Which units do Weight (kg) and Height expect?',
          answer: 'Weight (kg) expects kilograms and Height expects centimetres, even though the Height field label shows no unit. Enter 175 rather than 1.75 or inches.',
        },
        {
          question: 'What Activity factor numbers can I enter?',
          answer: 'Type any multiplier from 1 to 1.9, such as 1.2 for sedentary, 1.375 for light activity, 1.55 for moderate, 1.725 for active, or 1.9 for very active. Numbers outside 1–1.9 or blank entries clamp to the nearest bound.',
        },
        {
          question: 'Why does Cutting (−500) not stop at a minimum calorie floor?',
          answer: 'The Cutting and Bulking rows strictly subtract 500 or add 300 to estimated TDEE without medical minimums or individualized coaching. Treat all outputs as mathematical formula estimates rather than clinical advice.',
        },
      ],
      relatedSlugs: ['bmi-calculator', 'weight-converter', 'unit-converter'],
    },
  },
};

export default editorial;
