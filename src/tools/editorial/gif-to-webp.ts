import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'GIF to WebP — Keep Animation, Smaller Files',
      description: 'Convert a still or looping GIF to WebP on your device. Animation and looping carry over, with optional resize and lossless quality by default.',
    },
    marketing: {
      subtitle:
        'Convert a still or animated GIF to WebP. Looping and timing carry over, and blank size fields keep the display size.',
      howToHeading: 'Convert a GIF to an animated WebP',
      howToSteps: [
        'Choose one GIF file. Still images and looping animations are both accepted.',
        'Leave Width (px), Height (px), and WebP quality blank for full size and lossless output, or type your own values.',
        'Select Convert GIF to WebP, then download the WebP and check that it loops.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Motion survives the trip',
          body: 'Frame order and looping carry into the animated WebP, so stickers and demos keep playing after export.',
        },
        {
          icon: 'spark',
          title: 'Full color and soft transparency',
          body: 'GIF caps frames at 256 colors with hard-edged transparency. WebP keeps smooth shading and soft edges intact.',
        },
        {
          icon: 'sliders',
          title: 'Resize and quality in one pass',
          body: 'Blank Width (px) and Height (px) keep the display size, and blank WebP quality uses lossless output before you tune it.',
        },
      ],
      faqsHeading: 'GIF to WebP questions',
      faqs: [
        {
          question: 'Does the WebP keep playing like my GIF?',
          answer: 'Yes. Multi-frame GIFs export as animated WebP files that loop with their original timing. Still GIFs export as still WebP images.',
        },
        {
          question: 'Does converting to WebP lose quality or transparency?',
          answer: 'No. Blank WebP quality encodes losslessly, so every pixel is preserved exactly. See-through areas stay see-through with full soft-edge transparency.',
        },
        {
          question: 'What do blank Width, Height, and quality do?',
          answer: 'Blank Width (px) and Height (px) keep the display size of the animation. Blank WebP quality uses lossless output, and typed values trade detail for smaller files.',
        },
        {
          question: 'What are the file, size, and frame limits?',
          answer: 'Each conversion accepts one GIF up to 16 MB. Animations support up to 48 frames and 12 million pixels across full-size frames.',
        },
      ],
      relatedSlugs: ['gif-to-png', 'gif-to-jpg', 'webp-to-gif'],
    },
  },
};

export default editorial;
