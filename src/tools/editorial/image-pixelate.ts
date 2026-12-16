import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Pixelate an Image — Retro Mosaic PNG',
      description: 'Hide faces and plates or add a retro mosaic look. Tune the block strength across the whole photo and download a crisp PNG.',
    },
    marketing: {
      subtitle: 'Turn any photo into a chunky mosaic to hide details or get a retro game look, then save it as a PNG.',
      howToHeading: 'Pixelate a photo in three moves',
      howToSteps: [
        'Add one photo through Choose image.',
        'Set Pixel block size (px) between 2 and 80, using a light touch for texture or a heavy one to hide detail.',
        'Select Pixelate Image, inspect the preview, then download the PNG.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Whole-photo mosaic in one pass',
          body: 'Every part of the picture gets the same block treatment, so edges and faces stay evenly covered.',
        },
        {
          icon: 'sliders',
          title: 'Strength control that stays smooth',
          body: 'Raise the block setting for a heavier hide or lower it for a light retro texture with clean square edges.',
        },
        {
          icon: 'image',
          title: 'Crisp PNG export at full size',
          body: 'The result keeps the original photo size and saves as PNG, ready to share or post anywhere.',
        },
      ],
      faqsHeading: 'Pixelate Image questions',
      faqs: [
        {
          question: 'Does pixelation cover the whole photo or just one area?',
          answer: 'The whole photo is treated at one even strength, with no way to mark a single area. When only one spot needs hiding, crop that part out first or cover it before pixelating.',
        },
        {
          question: 'What file do I get back?',
          answer: 'You receive a PNG that matches the size and shape of the original. Color stays true and only fine detail turns to blocks.',
        },
        {
          question: 'Small blocks still show faces — what should I do?',
          answer: 'Raise the block setting and run the photo again until faces, plates, or text stop being readable. Always zoom the preview before sharing, since small screens hide leaks.',
        },
        {
          question: 'Why do thin lines look chunky after pixelating?',
          answer: 'Each block takes a single averaged color, so thin lines and small letters merge into squares. That flattening is the normal mosaic look, and a heavier setting makes it bolder.',
        },
      ],
      relatedSlugs: ['blur-image', 'grayscale-image', 'invert-image'],
    },
  },
};

export default editorial;
