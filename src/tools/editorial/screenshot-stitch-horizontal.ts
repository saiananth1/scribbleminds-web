import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Stitch Screenshots Side by Side Into One Image',
      description:
        'Join two or more screenshots into one wide strip that reads left to right. Shorter shots rest on white, and the result downloads as a single PNG.',
    },
    marketing: {
      subtitle:
        'Combine two or more screenshots into a single wide strip that reads left to right in the order you chose.',
      howToHeading: 'Stitch screenshots side by side',
      howToSteps: [
        'Pick two or more screenshots with Choose file(s), listed in the left-to-right order you want.',
        'Select Screenshot Stitch Horizontal to join the shots into one wide strip.',
        'Download the stitched PNG and share the single strip instead of separate files.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Upload order becomes reading order',
          body: 'Files join left to right in the order you chose them, so plan the sequence before you run.',
        },
        {
          icon: 'image',
          title: 'Mixed shots share one strip',
          body: 'Mix PNG, JPG, WebP, and other common shots in one run; each frame keeps its own width.',
        },
        {
          icon: 'grid',
          title: 'Tidy white backdrop',
          body: 'Shorter shots rest against clean white below them, so uneven captures still form one neat strip.',
        },
      ],
      faqsHeading: 'Screenshot stitch questions',
      faqs: [
        {
          question: 'What happens if I choose only one image?',
          answer:
            'The run stops and asks for more, since a single image has nothing to join. Add a second shot and run again.',
        },
        {
          question: 'Do my screenshots need the same height?',
          answer:
            'No. The strip grows to fit the tallest shot, and shorter ones rest against white beneath them.',
        },
        {
          question: 'What order do the images join in?',
          answer:
            'They join left to right in the order you chose them. Pick the files in story order before running.',
        },
        {
          question: 'Can I stack screenshots top to bottom instead?',
          answer:
            'Use the vertical stitching companion for tall scrolling captures. Keep this tool for views that read side by side.',
        },
      ],
      relatedSlugs: ['screenshot-stitch-vertical', 'image-compare', 'contact-sheet'],
    },
  },
};

export default editorial;
