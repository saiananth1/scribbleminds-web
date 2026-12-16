import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Add Caption Bar to Image — Top or Bottom',
      description: 'Place a short caption on a dark bar above or below a photo. Text up to 90 characters auto-fits the width and exports as PNG.',
    },
    marketing: {
      subtitle: 'Type Caption text, choose Position above or below the photo, and export the captioned PNG.',
      howToHeading: 'Add a caption bar to a photo',
      howToSteps: [
        'Choose an image to open it in the caption workspace.',
        'Type the words under Caption text and pick Position top or bottom.',
        'Select Add Caption and download the captioned PNG.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Auto-sized caption bar',
          body: 'The dark #111827 bar grows with image height while 16 px type scales to fit lines up to 90 characters.',
        },
        {
          icon: 'sliders',
          title: 'Top or bottom placement',
          body: 'Position moves the bar above or below the picture and shifts the photo pixels by the same bar height.',
        },
        {
          icon: 'shield',
          title: 'Empty captions refused',
          body: 'Running without Caption text stops with Enter a caption instead of producing a blank bar.',
        },
      ],
      faqsHeading: 'Add Caption questions',
      faqs: [
        {
          question: 'How long can my caption be?',
          answer: 'The bar draws up to 90 characters and shrinks the type so a 25-character line keeps clear margins on both edges. The confirmation message quotes only the first 40 characters.',
        },
        {
          question: 'Does the caption cover part of my photo?',
          answer: 'No. A new bar is added outside the picture, so a 120 × 80 photo with a 35 px bar downloads at 120 × 115 with every original pixel intact.',
        },
        {
          question: 'Can I style the caption with colors or fonts?',
          answer: 'The bar is always dark #111827 with white centered type. For custom colors, sizes, and positions, use Add Text to Image instead.',
        },
      ],
      relatedSlugs: ['add-text-to-image', 'meme-generator', 'watermark-image'],
    },
  },
};

export default editorial;
