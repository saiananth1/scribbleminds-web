import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Find Any Percentile From Pasted Numbers',
      description: 'Paste exam scores or timings to get quartiles, the median, and any custom percentile between the lowest and highest value.',
    },
    marketing: {
      subtitle: 'Paste a list of numbers and read off quartiles, the median, and any custom percentile you need for the same set.',
      howToHeading: 'Rank a list of numbers into percentiles',
      howToSteps: [
        'Paste your numbers into Input text, separated by spaces, commas, or line breaks.',
        'Type the level you care about into Percentile, such as 90 for the top tenth of the list.',
        'Select Percentile Calculator, then read the standard table plus your Custom row.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Ready-made quartile table',
          body: 'Every run lists the minimum, quartiles, median, and upper marks through the maximum, so spread is visible at a glance.',
        },
        {
          icon: 'sliders',
          title: 'One custom level per run',
          body: 'Type any level into Percentile to add a Custom row beside the standard marks, held between the ends of the list.',
        },
        {
          icon: 'check',
          title: 'Sorted before measuring',
          body: 'Values are ordered first, so pasting them out of sequence still gives the same median and quartile rows.',
        },
      ],
      faqsHeading: 'Percentile Calculator questions',
      faqs: [
        {
          question: 'What does the median row tell me?',
          answer: 'The median is the middle value of the sorted list. Half the numbers sit below it and half above, so it describes a typical value that moves less than an average when one entry is huge.',
        },
        {
          question: 'How should I read a custom result like P90?',
          answer: 'A value at the ninetieth mark sits above nine tenths of the list. If a new score beats that row, only one tenth of past entries did better.',
        },
        {
          question: 'What happens to words in my paste?',
          answer: 'Entries that are not numbers are skipped, so stray labels never shape the table. Only numeric entries are sorted and measured.',
        },
        {
          question: 'Why do P0 and P100 match my smallest and largest values?',
          answer: 'The ends of the table are the extremes of the sorted list. Middle rows fall where each share of the ordered list lands, so a row can sit between two numbers you pasted.',
        },
      ],
      relatedSlugs: ['standard-deviation', 'average-calculator', 'csv-analyzer'],
    },
  },
};

export default editorial;
