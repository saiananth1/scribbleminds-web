import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'DNG to PNG — Develop RAW Photos Losslessly',
      description: 'Develop a supported Bayer-mosaic DNG file into a lossless 8-bit sRGB PNG. Keep full developed size or fit smaller Width and Height for editing and print.',
    },
    marketing: {
      subtitle: 'Develop a compatible DNG camera file into a lossless 8-bit sRGB PNG for editing, print, or archiving.',
      howToHeading: 'Develop a DNG into a lossless PNG',
      howToSteps: [
        'Choose one supported Bayer-mosaic DNG file up to 16 MB.',
        'Leave Width (px) and Height (px) blank for the developed size, or type smaller values to fit proportionally.',
        'Select Convert DNG to PNG, then compare tones with the camera preview before editing.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Developed from sensor data',
          body: 'The Bayer grid develops directly into standard color with camera white balance, so tones can look flatter than the camera preview.',
        },
        {
          icon: 'sliders',
          title: 'Size stays photographic',
          body: 'Blank Width and Height keep the developed size, while typed values fit proportionally without stretching the frame.',
        },
        {
          icon: 'zap',
          title: 'Lossless working copy',
          body: 'PNG stores every developed pixel without further loss, giving editors and print layouts a clean starting point.',
        },
      ],
      faqsHeading: 'DNG to PNG questions',
      faqs: [
        {
          question: 'Why do colors differ from my camera preview?',
          answer: 'The file stores raw sensor data alongside a camera-tuned preview. Conversion develops the sensor data directly into standard color with camera white balance and skips the in-camera contrast curve, so results can look flatter or brighter.',
        },
        {
          question: 'Why is the exported PNG larger than a JPG of the same photo?',
          answer: 'PNG keeps every developed pixel exactly, so fine grain and detail take space. A JPG of the same picture discards some detail through lossy compression, which is why it measures smaller.',
        },
        {
          question: 'Which DNG files can this tool develop?',
          answer: 'Supported Bayer-mosaic DNG camera files develop as still images. Files renamed from other formats or missing readable sensor data are refused, so choose a genuine camera file.',
        },
      ],
      relatedSlugs: ['dng-to-jpg', 'photo-editor', 'compress-image'],
    },
  },
};

export default editorial;
