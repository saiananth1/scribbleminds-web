import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'JPG to PNG — Lossless Copy, Larger File',
      description: 'Convert a JPG photo to a lossless PNG at the same display dimensions. Later re-saves lose no further detail, though photo files usually grow larger.',
      heading: 'Convert JPG to PNG',
    },
    marketing: {
      subtitle: 'Save a JPG as a lossless PNG for editing or for a form that requires PNG.',
      howToHeading: 'Convert a JPG to a lossless PNG',
      howToSteps: [
        'Choose one JPG up to 16 MB, no more than 4,096 px per side.',
        'Leave Width (px) and Height (px) blank for the display dimensions, or set them to fit inside smaller bounds.',
        'Select Convert JPG to PNG, then compare the PNG bytes with the JPG before using it.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Lossless from here on',
          body: 'Decoded JPG pixels are stored without another lossy pass, so later saves in an editor stop degrading edges and colors.',
        },
        {
          icon: 'sliders',
          title: 'Same dimensions unless you fit smaller',
          body: 'Blank Width (px) and Height (px) keep display size with EXIF orientation applied. Typed values fit proportionally inside smaller bounds.',
        },
        {
          icon: 'eye',
          title: 'Know the size trade before replacing',
          body: 'Photos usually grow several times larger as PNG; only flat graphics shrink. Compare byte sizes before swapping the original.',
        },
      ],
      faqsHeading: 'JPG to PNG questions',
      faqs: [
        {
          question: 'Will converting JPG to PNG improve quality?',
          answer: 'No. The JPG is decoded once and its pixels are stored losslessly, so the PNG looks exactly like the decoded JPG, including any compression artifacts already present. Future saves in an editor will not degrade it further.',
        },
        {
          question: 'Why is the PNG larger than my JPG?',
          answer: 'PNG stores decoded pixels without further loss. Photos carry tiny grain and color shifts in every pixel, which take space. Flat graphics with large areas of one color can compress smaller.',
        },
        {
          question: 'Does the PNG gain transparency?',
          answer: 'No. JPG has no alpha channel, so the PNG exports fully opaque. To clear a background into transparency, remove it as a separate step instead of relying on format conversion.',
        },
        {
          question: 'Will dimensions and orientation stay the same?',
          answer: 'Display dimensions stay the same by default. Recorded EXIF orientation is applied to the pixels, so a photo stored sideways with an orientation tag exports upright. Optional Width and Height fit the result inside smaller bounds.',
        },
      ],
      relatedSlugs: ['png-to-jpg', 'remove-image-background', 'compress-image'],
    },
  },
};

export default editorial;
