import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Image Optimizer — One-Click WebP for the Web',
      description: 'Shrink a picture to WebP at a Quality from 1 to 100. Dimensions and transparency stay intact while bytes drop for faster pages.',
    },
    marketing: {
      subtitle: 'Choose a picture, set Quality, and export a lighter WebP at the same dimensions.',
      howToHeading: 'Optimize a picture to WebP',
      howToSteps: [
        'Choose a picture under Choose file(s) to open it.',
        'Set Quality, 72 by default, knowing 101 clamps to 100 and 0 to 1.',
        'Select Image Optimizer and download the same-size WebP.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'WebP-only fast path',
          body: 'Format is fixed to WebP, so one Quality dial trades file weight against sharpness with no format decision.',
        },
        {
          icon: 'eye',
          title: 'Pixels and alpha preserved',
          body: 'A 64 × 64 gradient keeps its dimensions while transparent strips and half-transparent pixels keep their alpha.',
        },
        {
          icon: 'sliders',
          title: 'Forgiving Quality input',
          body: 'Decimals round to whole numbers and out-of-range values clamp, so the run reports the exact percent used.',
        },
      ],
      faqsHeading: 'Image Optimizer questions',
      faqs: [
        {
          question: 'How is this different from Compress image?',
          answer: 'Image Optimizer always exports WebP with one Quality control and a savings row, while Compress image fits files under an exact byte ceiling in JPG or WebP. Use Optimizer for a quick lighter file.',
        },
        {
          question: 'Will optimization change my dimensions?',
          answer: 'No. A 64 × 64 gradient picture downloads at exactly 64 × 64 with alpha intact. Only the encoding and Quality change, never the pixel grid.',
        },
        {
          question: 'What Quality should I start with?',
          answer: 'Start at the default 72 and compare small lettering with the original. Lower it while edges stay crisp, and keep the original for future edits.',
        },
      ],
      relatedSlugs: ['compress-image', 'batch-compress', 'resize-image'],
    },
  },
};

export default editorial;
