import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'GIF to JPG — Still Frame for Any Form',
      description: 'Convert a still GIF or the first animation frame to JPG. Transparency flattens onto white, with optional resize and quality control.',
    },
    marketing: {
      subtitle: 'Save a still GIF or the first frame of an animation as a JPG image. Keep the original size or resize it before downloading.',
      howToHeading: 'Convert a GIF to a JPG still',
      howToSteps: [
        'Choose one GIF; looping graphics export only the first frame.',
        'Leave Width (px), Height (px), and JPG quality blank for the original size and default quality, or type your own values.',
        'Select Convert GIF to JPG and download the JPG.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Transparency flattens onto white',
          body: 'JPEG has no transparency channel. See-through areas become white, and soft edges blend into white during encoding.',
        },
        {
          icon: 'sliders',
          title: 'Resize and quality in one pass',
          body: 'Leave Width (px) and Height (px) blank for full size, or fit inside both bounds. JPG quality accepts whole numbers from 1 to 100.',
        },
        {
          icon: 'zap',
          title: 'Animation becomes a still frame',
          body: 'Only the first displayed frame of a looping GIF is saved. Timing and later frames are discarded.',
        },
      ],
      faqsHeading: 'GIF to JPG questions',
      faqs: [
        {
          question: 'What happens to transparent areas in my GIF?',
          answer: 'JPEG has no transparency, so see-through regions composite over solid white. Fully clear pixels become pure white.',
        },
        {
          question: 'What happens to an animated GIF?',
          answer: 'Only the first displayed frame is exported as a still JPG. Frame timing and later frames are discarded.',
        },
        {
          question: 'Which quality does a blank field use?',
          answer: 'A blank field encodes at quality 92. Lower the value to shrink the file, or raise it to protect fine detail.',
        },
        {
          question: 'Is there a file size limit?',
          answer: 'GIF sources up to 16 MB are accepted. Shrink anything larger first with Compress image or Resize image.',
        },
      ],
      relatedSlugs: ['gif-to-png', 'gif-to-webp', 'gif-to-avif'],
    },
  },
};

export default editorial;
