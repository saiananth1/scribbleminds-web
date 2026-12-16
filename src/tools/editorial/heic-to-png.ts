import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'HEIC to PNG — Lossless Copy for Editing',
      description: 'Convert a still iPhone HEIC photo to PNG with lossless quality. Full dimensions are kept for editing, though files usually run larger than HEIC.',
    },
    marketing: {
      subtitle: 'Convert iPhone and iPad HEIC photos to PNG. Keep the original dimensions or set a new size before saving.',
      howToHeading: 'Convert an iPhone HEIC photo losslessly',
      howToSteps: [
        'Choose one still HEIC or HEIF photo up to 16 MB and 4,096 px per side.',
        'Leave Width (px) and Height (px) blank for full dimensions, or set them to fit inside smaller bounds.',
        'Select Convert HEIC to PNG, then download the lossless image and compare its size with any limit.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Lossless pixels for editing',
          body: 'The primary still photo decodes once into PNG without another lossy pass, so later edits and re-saves lose nothing further.',
        },
        {
          icon: 'layers',
          title: 'Only the still photo travels',
          body: 'Depth maps, HDR gain maps, Live Photo motion, and sequences stay behind; a single 8-bit sRGB frame is exported.',
        },
        {
          icon: 'shield',
          title: 'Location data stays behind',
          body: 'GPS coordinates, camera details, and color profiles are stripped from the PNG, so sharing it reveals nothing about where it was taken.',
        },
      ],
      faqsHeading: 'HEIC to PNG questions',
      faqs: [
        {
          question: 'Do Live Photos or HDR extras carry into the PNG?',
          answer: 'No. Only the primary still photo exports as 8-bit sRGB. Depth maps, gain maps, motion, and burst sequences are discarded, and HEVC sequences are refused with a still-image message.',
        },
        {
          question: 'Will the PNG be larger than my HEIC?',
          answer: 'Usually much larger. HEIC uses efficient HEVC compression while PNG stores every pixel losslessly. A 4032 × 3024 photo converts at full size but can reach several megabytes, so compare the download with any byte limit.',
        },
        {
          question: 'Does the PNG stay upright and keep its location?',
          answer: 'Recorded orientation is applied to the pixels during decoding, so portrait shots export upright. GPS coordinates, camera details, and color profiles are stripped from the PNG.',
        },
      ],
      relatedSlugs: ['heic-to-jpg', 'remove-image-background', 'compress-image'],
    },
  },
};

export default editorial;
