import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Add Image Border — Custom Frame Width & Colour',
      description: 'Pad all four edges of a picture with a 2–200 px solid border in any hex colour without cropping pixels, and download a full-resolution PNG.',
    },
    marketing: {
      subtitle: 'Add an even 2 to 200 px solid matte frame around all four sides of an image and export a PNG.',
      howToHeading: 'Add a solid frame around an image',
      howToSteps: [
        'Pick a picture under Choose image.',
        'Set Border width (px) between 2 and 200 and choose a Frame color.',
        'Select Add Border, check the updated pixel size, and download the PNG.',
      ],
      features: [
        {
          icon: 'crop',
          title: 'Every edge pixel stays visible',
          body: 'The canvas expands outward by twice the border width on each axis so nothing around the perimeter is cropped.',
        },
        {
          icon: 'sliders',
          title: 'Clamped 2 to 200 px frames',
          body: 'Border width rounds to whole pixels and clamps between 2 px and 200 px, starting at a 24 px white mat.',
        },
        {
          icon: 'check',
          title: 'Solid mat behind transparent artwork',
          body: 'Frame color fills the entire canvas before drawing your image on top, giving transparent logos an even backdrop.',
        },
      ],
      faqsHeading: 'Image Border questions',
      faqs: [
        {
          question: 'Does adding a border cover any outer edges of my picture?',
          answer: 'No. Adding a 36 px border to a 240 × 120 px image outputs a 312 × 192 px PNG, shifting your uncropped image to offset (36, 36).',
        },
        {
          question: 'What happens if I type a border width below 2 or above 200?',
          answer: 'The processor rounds decimals to whole pixels and clamps values between 2 px and 200 px, so typing 0 produces 2 px and typing 500 produces 200 px.',
        },
        {
          question: 'How does Frame color affect PNGs with transparent backgrounds?',
          answer: 'Frame color fills the full canvas before your image is drawn, so transparent areas behind icons or cutouts show the chosen border colour.',
        },
      ],
      relatedSlugs: ['rounded-corners', 'add-caption', 'image-filters'],
    },
  },
};

export default editorial;
