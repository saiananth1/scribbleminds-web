import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Fluid Type Sizes — clamp() Line Generator',
      description:
        'Set smallest and largest type with narrow and wide screen bounds to get one fluid font-size line plus a three-row size table.',
    },
    marketing: {
      subtitle:
        'Enter small and large text sizes with narrow and wide screen bounds to generate one fluid font-size line for your stylesheet.',
      howToHeading: 'Build a fluid font-size line',
      howToSteps: [
        'Enter Min size and Max size for the smallest and largest text.',
        'Enter Min viewport and Max viewport for the narrow and wide screen bounds.',
        'Select Responsive Font Calculator and copy the font-size line into your stylesheet.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Smooth scaling between fixed ends',
          body: 'Holds the small size on narrow screens and the large size on wide screens, growing steadily between the two bounds.',
        },
        {
          icon: 'file-text',
          title: 'Paste-ready declaration plus size table',
          body: 'Returns a single font-size line for stylesheets alongside a three-row table showing the locked ends and the midpoint.',
        },
        {
          icon: 'eye',
          title: 'Floor and ordering guards',
          body: 'Keeps the small size at or above the minimum and lifts the wide bound past the narrow one, so results stay ordered.',
        },
      ],
      faqsHeading: 'Responsive Font Calculator questions',
      faqs: [
        {
          question: 'What does the font-size line do?',
          answer:
            'It pins text at the small size on narrow screens and at the large size on wide screens. Between the bounds the middle term lets the size grow smoothly with the screen.',
        },
        {
          question: 'What does the three-row table show?',
          answer:
            'It shows the locked small size at the narrow bound and the locked large size at the wide bound. The middle row shows the midpoint size for a quick sanity check.',
        },
        {
          question: 'What happens if the large size is below the small size?',
          answer:
            'The tool raises the large entry to match the small one. The result then holds steady instead of shrinking as screens widen.',
        },
        {
          question: 'What happens if the wide bound sits too close to the narrow one?',
          answer:
            'The tool lifts the wide bound just past the narrow one. The line then still has room to grow between the two ends.',
        },
      ],
      relatedSlugs: ['clamp-generator', 'type-scale', 'px-to-rem'],
    },
  },
};

export default editorial;
