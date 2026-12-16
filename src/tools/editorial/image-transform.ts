import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Image Transform — Rotate, Flip, Crop & Frame',
      description: 'Rotate 0°–270°, flip, center-crop by aspect ratio, and add a 0–120 px border frame to up to 20 images at once, downloading PNG or ZIP.',
    },
    marketing: {
      subtitle: 'Combine clockwise rotation, mirroring, aspect-ratio center cropping, and colored border framing on up to 20 images.',
      howToHeading: 'Transform and frame one or more images',
      howToSteps: [
        'Choose up to 20 image files under 40 megapixels each.',
        'Set Degrees (0, 90, 180, or 270), Flip, Crop ratio, Frame thickness (px), and Frame color.',
        'Select Image Transform and download the single PNG or transformed-images.zip archive.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Single PNG or 20-file ZIP',
          body: 'One input returns a PNG file immediately; two to 20 inputs bundle into transformed-images.zip using the same settings.',
        },
        {
          icon: 'crop',
          title: 'Five aspect-ratio center crops',
          body: 'Applies 1:1, 4:5, 16:9, 4:3, or 3:2 centered cropping to rotated dimensions before adding any border frame.',
        },
        {
          icon: 'grid',
          title: '0 to 120 px solid framing',
          body: 'Adds a uniform colored border around the cropped canvas, adding twice Frame thickness (px) to final dimensions.',
        },
      ],
      faqsHeading: 'Image Transform questions',
      faqs: [
        {
          question: 'Why did entering 45 or -90 in Degrees produce no rotation?',
          answer: 'Degrees accepts only 0, 90, 180, or 270 after rounding. Any other number such as 45, -90, or 360 runs as 0° without rotating the image.',
        },
        {
          question: 'What happens if I select more than 20 images?',
          answer: 'The decoder loads at most 20 images per batch, so picking 21 or more stops the run with an error instead of trimming the list. Split larger folders into batches of 20.',
        },
        {
          question: 'In what order are flip, rotation, crop, and frame applied?',
          answer: 'The processor applies Flip in source axes, rotates clockwise by Degrees, center-crops the rotated result to Crop ratio, and draws the colored Frame thickness (px) last around the outside.',
        },
      ],
      relatedSlugs: ['rotate-image', 'flip-image', 'batch-crop'],
    },
  },
};

export default editorial;
