import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Storage Converter — MB to GB & Binary Sizes',
      description: 'Convert digital storage across bytes, KB, MB, GB, TB, and PB on binary 1,024 steps with a full six-unit table.',
    },
    marketing: {
      subtitle: 'Enter one file or drive size to read its value in bytes through petabytes side by side on the binary 1,024 ladder.',
      howToHeading: 'Convert storage across binary units',
      howToSteps: [
        'Enter the amount in Size.',
        'Select Convert Bytes to open the workspace and reveal From and To.',
        'Pick units in From and To, then select Convert Bytes again to read every equivalent.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Binary 1,024 ladder throughout',
          body: 'Each step multiplies by 1,024, so 1,024 B reads exactly 1 KB and 1 MB reads 1,048,576 B, never 1,000,000.',
        },
        {
          icon: 'grid',
          title: 'Six-unit storage table per entry',
          body: 'Lists B, KB, MB, GB, TB, and PB for one entry, so 1,024 MB shows 1,073,741,824 B beside 1 GB at once.',
        },
        {
          icon: 'check',
          title: 'Fractional, empty, and negative sizes',
          body: 'Accepts decimals such as 1.5 GB, which reads 1,536 MB. Clearing Size counts as 0 and negatives convert as negatives.',
        },
      ],
      faqsHeading: 'Bytes & Storage Converter questions',
      faqs: [
        {
          question: 'Why does 1,000 B read 0.976563 KB here?',
          answer: 'Each step divides by 1,024, not 1,000. So 1,000 divided by 1,024 gives 0.9765625, rounded to six decimals as 0.976563 KB.',
        },
        {
          question: 'Does this use bits or decimal gigabytes?',
          answer: 'Neither. Units run B through PB on binary 1,024 multiples. Bits, KiB labels, and times-1,000 decimal gigabytes are not listed.',
        },
        {
          question: 'Why does my drive show fewer GB than advertised?',
          answer: 'Drive makers often count decimal gigabytes at times 1,000, while this tool counts binary gibibytes at times 1,024. A decimal 1 TB drive reads about 931 GB here.',
        },
      ],
      relatedSlugs: ['unit-converter', 'resolution-calculator', 'aspect-ratio'],
    },
  },
};

export default editorial;
