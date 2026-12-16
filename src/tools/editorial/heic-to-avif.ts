import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'HEIC to AVIF — Compact Photos for the Web',
      description: 'Convert an iPhone HEIC photo to AVIF in your browser. Keep full size or fit smaller dimensions, tune quality, and get a compact file for modern browsers.',
    },
    marketing: {
      subtitle: 'Turn an iPhone HEIC photo into a compact AVIF image that modern browsers open, keeping full size or fitting smaller dimensions before saving.',
      howToHeading: 'Convert an iPhone HEIC photo to AVIF',
      howToSteps: [
        'Choose one HEIC or HEIF photo.',
        'Leave Width (px), Height (px), and AVIF quality blank for the original look, or type smaller values.',
        'Select Convert HEIC to AVIF, then download the AVIF image.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'A real AVIF, not a renamed file',
          body: 'Renaming a photo to end in .avif leaves HEIF bytes that browsers reject. Conversion writes a genuine AVIF that opens in modern browsers.',
        },
        {
          icon: 'compress',
          title: 'Compact file for fast pages',
          body: 'AVIF re-encodes the photo with modern compression, so the download stays far smaller than the HEIC while keeping everyday detail.',
        },
        {
          icon: 'sliders',
          title: 'Size and quality in one pass',
          body: 'Blank size and quality fields keep the original look at the default setting. Typed values shrink the picture or trade bytes for detail.',
        },
      ],
      faqsHeading: 'HEIC to AVIF questions',
      faqs: [
        {
          question: 'Why convert HEIC to AVIF instead of JPG?',
          answer: 'AVIF files run far smaller than JPG at similar visual quality, which helps image-heavy pages load faster. All current browsers open AVIF, though some older desktop tools and strict forms still prefer JPG or PNG. Convert the same photo to JPG when the destination demands it.',
        },
        {
          question: 'What happens to Live Photos, depth effects, or location details?',
          answer: 'Only the primary still photo is exported. Depth maps, motion clips, and location metadata are discarded during decoding. Keep the HEIC original if you need those extras later.',
        },
        {
          question: 'What do blank Width, Height, and quality do?',
          answer: 'Blank Width (px) and Height (px) keep the display size of the photo. Blank AVIF quality uses the default of 85. Typed values from 1 to 100 trade file size against detail.',
        },
        {
          question: 'What are the file and size limits?',
          answer: 'Each conversion accepts one photo up to 16 MB. Larger files are refused, so reduce the picture in an editor first and try again.',
        },
      ],
      relatedSlugs: ['heic-to-jpg', 'heic-to-png', 'heic-to-webp'],
    },
  },
};

export default editorial;
