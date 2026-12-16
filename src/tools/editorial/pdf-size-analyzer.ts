import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Find What Makes a PDF File Large',
      description:
        'Open a PDF to see total size, per-page average, image objects, and font count in one table, with a plain tip on where the weight comes from.',
    },
    marketing: {
      subtitle:
        'Drop in a PDF to learn what fills it, from page count and images to fonts, before you try to shrink it.',
      howToHeading: 'Break down the size of a PDF',
      howToSteps: [
        'Add one PDF through Choose file(s).',
        'Select PDF Size Analyzer to build the size table.',
        'Read the total size and per-page average, then the image and font counts with the tip row.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Size drivers in one table',
          body: 'Total size, page count, image objects, and font count sit side by side, so the likely weight source is plain to see.',
        },
        {
          icon: 'search',
          title: 'Per-page average without math',
          body: 'The summary line reports total size alongside a per-page average, so heavy files and light files read the same way.',
        },
        {
          icon: 'info',
          title: 'Next-step tip in the table',
          body: 'A tip row reads the image count and points toward Compress PDF when pictures dominate, so the next move stays clear.',
        },
      ],
      faqsHeading: 'PDF Size Analyzer questions',
      faqs: [
        {
          question: 'What exactly does the result table show?',
          answer:
            'You get total size with a per-page average. The table also counts pages with embedded image objects and distinct fonts. A short tip row names where the weight likely comes from.',
        },
        {
          question: 'What does the Tip row mean?',
          answer:
            'It reads the image count and suggests the practical follow-up. When image objects are present it points toward Compress PDF. When none are found it notes the weight sits in text and structure.',
        },
        {
          question: 'Why does my file show no image objects?',
          answer:
            'Some documents hold words and vector shapes only. The table then reports zero image objects and the tip notes structure carries the weight.',
        },
        {
          question: 'Does the analyzer change my PDF?',
          answer:
            'No. It only reads the file and shows the breakdown on screen.',
        },
      ],
      relatedSlugs: ['compress-pdf', 'pdf-structure', 'pdf-fonts'],
    },
  },
};

export default editorial;
