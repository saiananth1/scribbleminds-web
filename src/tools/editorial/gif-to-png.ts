import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'GIF to PNG — Still Frame, Lossless Quality',
      description:
        'Convert a GIF to PNG on your device. Animated files save as a still of the first frame with transparency kept and an optional resize before download.',
    },
    marketing: {
      subtitle:
        'Save a still GIF or the first frame of an animation as a PNG image. Keep the original size or resize it before downloading.',
      howToHeading: 'Convert a GIF to a PNG still',
      howToSteps: [
        'Choose one GIF file. Still images and animations are both accepted.',
        'Leave Width (px) and Height (px) blank to keep the display size, or type one value to fit the image smaller.',
        'Select Convert GIF to PNG, then download the PNG and check transparency.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Animation becomes one still',
          body: 'Only the first displayed frame is saved. Motion and looping are dropped, so keep the GIF when playback matters.',
        },
        {
          icon: 'layers',
          title: 'Transparency stays transparent',
          body: 'Fully transparent GIF pixels land transparent in the PNG. The still stores them without lossy softening.',
        },
        {
          icon: 'sliders',
          title: 'Resize before export',
          body: 'Blank size fields keep display dimensions. Typed values fit the still proportionally inside smaller bounds.',
        },
      ],
      faqsHeading: 'GIF to PNG questions',
      faqs: [
        {
          question: 'What happens to an animated GIF?',
          answer:
            'Only the first displayed frame is saved as a still PNG. Timing and looping are discarded. Convert to WebP instead when the animation must keep playing.',
        },
        {
          question: 'Does transparency survive the conversion?',
          answer:
            'Yes. Pixels stored as fully transparent in the GIF stay transparent in the PNG, so cutouts and clear backgrounds remain clear.',
        },
        {
          question: 'Why is the PNG larger than my GIF?',
          answer:
            'PNG stores every pixel exactly as shown, while GIF packs flat areas tightly. Smooth photos and gradients usually grow. Run Compress image afterward for a smaller lossy file.',
        },
        {
          question: 'What are the size limits?',
          answer:
            'You can convert GIF files up to 16 MB, with at most 4,096 pixels on either side and 12.5 megapixels. Animated files support up to 48 frames and 12 million pixels across full-size frames.',
        },
      ],
      relatedSlugs: ['gif-to-webp', 'gif-to-jpg', 'compress-image'],
    },
  },
};

export default editorial;
