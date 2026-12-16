import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Stitch Screenshots Into One Tall Image',
      description:
        'Merge phone and desktop screenshots into one tall PNG that reads top to bottom in upload order. Mixed widths align left on white.',
    },
    marketing: {
      subtitle:
        'Turn scattered phone and desktop captures into one tall picture that reads top to bottom, ready to share anywhere.',
      howToHeading: 'Stitch screenshots into one strip',
      howToSteps: [
        'Select two or more screenshots with Choose file(s); they stack in the order you add them.',
        'Check the list order before running, since the first file becomes the top of the strip.',
        'Select Screenshot Stitch Vertical and download the tall PNG.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Upload order becomes reading order',
          body: 'The first capture lands on top and each later one follows beneath, so add screens in the order the story should read.',
        },
        {
          icon: 'image',
          title: 'One tall PNG on white',
          body: 'Every capture keeps its own height while narrower shots align left, with the leftover edge filled white.',
        },
        {
          icon: 'files-stack',
          title: 'Mixed captures join one strip',
          body: 'Phone and desktop shots in common formats stack into the same strip and download as a single PNG.',
        },
      ],
      faqsHeading: 'Screenshot Stitch Vertical questions',
      faqs: [
        {
          question: 'What order do my screenshots appear in?',
          answer:
            'Top to bottom in the order you added them. Put the opening screen first and each following screen after it, then check the strip before sharing.',
        },
        {
          question: 'What happens when my screenshots have different widths?',
          answer:
            'The strip matches the widest capture. Narrower shots align to the left edge, and the remaining space stays white.',
        },
        {
          question: 'What file do I get back?',
          answer:
            'A tall PNG that opens in any image viewer and shares anywhere pictures are accepted.',
        },
        {
          question: 'Can I change the order after stitching?',
          answer:
            'The download is one flattened picture, so the order cannot be edited inside it. Reopen the tool with the files in the corrected order and run again.',
        },
      ],
      relatedSlugs: ['screenshot-stitch-horizontal', 'contact-sheet', 'image-compare'],
    },
  },
};

export default editorial;
