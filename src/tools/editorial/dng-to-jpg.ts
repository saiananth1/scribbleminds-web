import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'DNG to JPG — Develop RAW Photos Fast',
      description: 'Develop a supported Bayer-mosaic DNG camera file into an 8-bit sRGB JPG. Keep full size or fit smaller dimensions; quality defaults to 92.',
    },
    marketing: {
      subtitle: 'Develop a compatible DNG camera file into an 8-bit sRGB JPG image for sharing or upload forms.',
      howToHeading: 'Develop a DNG into a JPG',
      howToSteps: [
        'Choose one supported Bayer-mosaic .dng file up to 16 MB.',
        'Leave Width (px), Height (px), and JPG quality blank for the developed size at 92, or type smaller values.',
        'Select Convert DNG to JPG, then compare tones with the camera preview before sharing.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Developed, not preview-copied',
          body: 'The Bayer sensor grid demosaics directly into 8-bit sRGB with camera white balance, so tones can look flatter than the camera preview.',
        },
        {
          icon: 'sliders',
          title: 'Size and quality stay photographic',
          body: 'Blank fields keep the developed dimensions at quality 92; typed Width (px) fits proportionally and 1–100 trades bytes for detail.',
        },
        {
          icon: 'zap',
          title: 'RAW stays yours',
          body: 'Only a JPG is exported; the DNG keeps its sensor data untouched for a later, careful develop in dedicated software.',
        },
      ],
      faqsHeading: 'DNG to JPG questions',
      faqs: [
        {
          question: 'Why do colors differ from my camera preview?',
          answer: 'The file bundles raw sensor data with a camera-tuned preview. Conversion demosaics the Bayer grid directly into 8-bit sRGB with camera white balance, skipping the in-camera contrast curve, so results can look flatter or brighter.',
        },
        {
          question: 'What size and quality does a blank form use?',
          answer: 'Blank Width, Height, and JPG quality keep the developed dimensions at quality 92. A 96 × 64 test file exported near 1.4 KB, while quality 75 of the same picture measured smaller. Typed Width fits proportionally.',
        },
        {
          question: 'Which DNG files are supported?',
          answer: 'Supported Bayer-mosaic DNG files develop as still 8-bit images. Plain text renamed to .dng, PNG bytes in disguise, and TIFF-like headers without DNG data are refused with a clear unreadable-file message.',
        },
      ],
      relatedSlugs: ['dng-to-png', 'photo-editor', 'compress-image'],
    },
  },
};

export default editorial;
