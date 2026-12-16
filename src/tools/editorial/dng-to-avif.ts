import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'DNG to AVIF — Develop RAW Photos Fast',
      description: 'Develop a supported Bayer-mosaic DNG camera file into a compact AVIF image. Keep full developed size or fit smaller dimensions with adjustable quality.',
    },
    marketing: {
      subtitle: 'Develop a compatible DNG camera file into a compact AVIF image for fast web pages, with optional resize and quality control.',
      howToHeading: 'Develop a DNG into an AVIF',
      howToSteps: [
        'Choose one supported Bayer-mosaic DNG file up to 16 MB.',
        'Leave Width (px), Height (px), and AVIF quality blank for the developed size at the default, or type smaller values.',
        'Select Convert DNG to AVIF, then compare tones with the camera preview before sharing.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Developed, not preview-copied',
          body: 'The Bayer sensor grid demosaics directly into 8-bit sRGB with camera white balance, so tones can look flatter than the camera preview.',
        },
        {
          icon: 'compress',
          title: 'Compact AVIF for web delivery',
          body: 'AVIF re-encodes the developed picture with modern compression into far fewer bytes for fast web delivery.',
        },
        {
          icon: 'sliders',
          title: 'Size and quality in one pass',
          body: 'Blank fields keep the developed size at the default quality, while typed Width and Height fit the picture proportionally.',
        },
      ],
      faqsHeading: 'DNG to AVIF questions',
      faqs: [
        {
          question: 'Why do colors differ from my camera preview?',
          answer: 'The file bundles raw sensor data with a camera-tuned preview. Conversion demosaics the Bayer grid directly into sRGB with camera white balance, skipping the in-camera contrast curve, so results can look flatter or brighter.',
        },
        {
          question: 'What size and quality does a blank form use?',
          answer: 'Blank Width, Height, and AVIF quality keep the developed size at the default of 85. Typed sizes fit proportionally, and lower quality values shrink the file while higher ones keep detail.',
        },
        {
          question: 'Which DNG files are supported?',
          answer: 'Only supported Bayer-mosaic DNG files develop, and each run exports a still image. Other files carrying thumbnail data or non-DNG bytes are refused, so pick another DNG and try again.',
        },
        {
          question: 'Where can I use the AVIF afterward?',
          answer: 'AVIF suits fast web pages and current browsers, pairing small files with full detail. Older desktop tools and some upload forms still prefer JPG or PNG, so keep the DNG for a later develop if a portal rejects the file.',
        },
      ],
      relatedSlugs: ['dng-to-jpg', 'dng-to-png', 'dng-to-webp'],
    },
  },
};

export default editorial;
