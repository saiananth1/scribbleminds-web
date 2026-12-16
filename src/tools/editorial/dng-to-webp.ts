import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'DNG to WebP — Develop RAW Photos Fast',
      description: 'Develop a supported Bayer-mosaic DNG file into a lossless WebP image. Keep full size or fit smaller Width and Height for fast web pages.',
    },
    marketing: {
      subtitle: 'Develop a compatible DNG camera file into a lossless WebP image for fast web pages, with optional resize before sharing.',
      howToHeading: 'Develop a DNG into a WebP',
      howToSteps: [
        'Choose one supported Bayer-mosaic DNG file up to 16 MB.',
        'Leave Width (px), Height (px), and WebP quality blank for lossless output at the developed size, or type smaller values.',
        'Select Convert DNG to WebP, then compare tones with the camera preview before sharing.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Developed, not preview-copied',
          body: 'The Bayer sensor grid develops directly into 8-bit color with camera white balance, so tones can look flatter than the camera preview.',
        },
        {
          icon: 'compress',
          title: 'Lossless WebP for fast pages',
          body: 'WebP encodes the developed picture losslessly by default with modern compression for fast web delivery.',
        },
        {
          icon: 'sliders',
          title: 'Size and quality in one pass',
          body: 'Blank fields keep the developed size as lossless WebP, while typed Width and Height fit the picture proportionally.',
        },
      ],
      faqsHeading: 'DNG to WebP questions',
      faqs: [
        {
          question: 'Why do colors differ from my camera preview?',
          answer: 'The file bundles raw sensor data with a camera-tuned preview. Conversion develops the Bayer grid directly into standard color with camera white balance, skipping the in-camera contrast curve, so results can look flatter or brighter.',
        },
        {
          question: 'What size and quality does a blank form use?',
          answer: 'Blank Width, Height, and WebP quality keep the developed size with lossless output. Typed sizes fit proportionally, and a typed quality value trades some detail for fewer bytes.',
        },
        {
          question: 'Which DNG files are supported?',
          answer: 'Only supported Bayer-mosaic DNG files develop, and each run exports a still image. Other files carrying thumbnail data or non-DNG bytes are refused, so pick another DNG and try again.',
        },
        {
          question: 'Where can I use the WebP afterward?',
          answer: 'WebP suits fast web pages and current browsers, pairing lossless detail with small files. Older desktop tools and some upload forms still prefer JPG or PNG, so keep the DNG for a later develop if a portal rejects the file.',
        },
      ],
      relatedSlugs: ['dng-to-jpg', 'dng-to-png', 'dng-to-avif'],
    },
  },
};

export default editorial;
