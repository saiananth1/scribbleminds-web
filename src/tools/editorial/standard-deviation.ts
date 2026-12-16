import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Standard Deviation & Variance Calculator',
      description:
        'Paste a list of numbers to get sample and population standard deviation, variance, mean, and count. Separators can mix freely.',
    },
    marketing: {
      subtitle:
        'See how spread out a set of numbers is, with sample and population figures plus the mean in one instant table.',
      howToHeading: 'Calculate standard deviation from a list',
      howToSteps: [
        'Paste numbers into Input text, separated by commas, spaces, or line breaks.',
        'Select Standard Deviation Calculator to compute both sample and population figures.',
        'Read the results table for count, mean, each variance, and each standard deviation.',
      ],
      features: [
        {
          icon: 'data',
          title: 'Sample and population in one pass',
          body: 'Reports both variants side by side so you can match a full group or a drawn sample without rerunning.',
        },
        {
          icon: 'sliders',
          title: 'Forgiving number entry',
          body: 'Commas, spaces, and line breaks mix freely, and stray words are skipped while recognized numbers still count.',
        },
        {
          icon: 'check',
          title: 'Mean and count alongside spread',
          body: 'Each run also shows the average and how many values entered, giving the deviation context at a glance.',
        },
      ],
      faqsHeading: 'Standard deviation questions',
      faqs: [
        {
          question: 'Population or sample figure — which fits my numbers?',
          answer:
            'Population fits when your numbers cover everyone you care about, such as every delivery in a week. The sample figure fits a slice of something larger, such as a survey of voters.',
        },
        {
          question: 'What happens if I paste words or leave the box empty?',
          answer:
            'Words and blanks are ignored and only recognized numbers are counted. If nothing numeric remains, the tool asks for at least one number before it can compute.',
        },
        {
          question: 'Why is the sample figure always a little larger?',
          answer:
            'The sample variance divides by one less than the count, which corrects for estimating from a slice. With a single value the sample variance and deviation both read zero.',
        },
        {
          question: 'What does a larger standard deviation tell me?',
          answer:
            'It means values stray further from the average, so results are less consistent. A small one means readings cluster near the mean.',
        },
      ],
      relatedSlugs: ['percentile-calculator', 'average-calculator', 'csv-analyzer'],
    },
  },
};

export default editorial;
