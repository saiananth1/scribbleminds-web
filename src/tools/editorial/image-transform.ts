import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Image Transform — Flip, Rotate, Crop & Frame',
      description:
        'Flip, rotate, center-crop, and frame up to 20 images in one run. Snaps degrees to 90° steps and delivers PNG files or a ZIP.',
    },
    marketing: {
      subtitle:
        'Stack a flip, a quarter-turn rotation, a center crop, and a frame across up to 20 images at once.',
      howToHeading: 'Transform a batch of images',
      howToSteps: [
        'Choose up to 20 images to open the Degrees, Flip, Crop ratio, and Frame thickness (px) controls.',
        'Set Degrees to 0, 90, 180, or 270, pick Flip and Crop ratio, and set Frame thickness (px) up to 120.',
        'Run Image Transform and download the PNG, or the ZIP when several files ran together.',
      ],
      features: [
        {
          icon: 'rotate',
          title: 'Fixed order pipeline',
          body: 'Each image flips first, rotates clockwise, crops its center, then gains the frame, so a quarter turn reshapes the crop.',
        },
        {
          icon: 'layers',
          title: 'One PNG or a ZIP',
          body: 'A single image downloads as its stem plus -transformed, while multi-file runs deliver transformed-images.zip with every result.',
        },
        {
          icon: 'sliders',
          title: 'Snapped degrees, capped frame',
          body: 'Degrees outside 0, 90, 180, or 270 fall back to 0, and Frame thickness (px) clamps between 0 and 120.',
        },
      ],
      faqsHeading: 'Image Transform questions',
      faqs: [
        {
          question: 'How do Degrees and Flip combine?',
          answer:
            'Flip mirrors the source axes first, then Degrees rotates the result clockwise. Flip horizontal at Degrees 0 swaps left and right pairs, while 90 turns an 80 × 40 photo into 40 × 80.',
        },
        {
          question: 'What does Crop ratio 1:1 do to a wide photo?',
          answer:
            'The crop centers on the rotated dimensions, so an 80 × 40 source becomes a centered 40 × 40 square cut from x = 20. Choose none to keep the full frame.',
        },
        {
          question: 'How does the frame change output size?',
          answer:
            'Frame thickness (px) pads every side in Frame color, so 6 px on an 80 × 40 image exports 92 × 52 with the picture starting at (6, 6). A 10 px frame adds 20 px to each dimension.',
        },
        {
          question: 'Why did my 21-file run stop?',
          answer:
            'Decoding loads at most 20 files, so adding a 21st stops the run instead of trimming the batch. Split the set and run each part separately.',
        },
      ],
      relatedSlugs: ['rotate-image', 'flip-image', 'crop-image'],
    },
  },
};

export default editorial;
