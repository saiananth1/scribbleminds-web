import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'DNG to TIFF — Lossless RAW Archive Copy',
      description: 'Develop a supported Bayer-mosaic DNG camera file into a lossless single-page TIFF for print and archives. Keep full size or fit smaller first.',
    },
    marketing: {
      subtitle: 'Develop a compatible DNG camera file into a lossless single-page TIFF for print layouts and archives, at full developed size.',
      howToHeading: 'Develop a DNG into an archival TIFF',
      howToSteps: [
        'Choose one supported Bayer-mosaic DNG file up to 16 MB.',
        'Leave Width (px) and Height (px) blank for the developed size, or type smaller values to fit proportionally.',
        'Select Convert DNG to TIFF, then download the TIFF for print or archiving.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Developed, not preview-copied',
          body: 'The Bayer sensor grid develops directly into 8-bit sRGB using camera white balance, so tones can look flatter than the on-camera preview.',
        },
        {
          icon: 'convert',
          title: 'Lossless page for print',
          body: 'Developed pixels are stored without another lossy pass, so the TIFF suits print layouts and long-term archives.',
        },
        {
          icon: 'sliders',
          title: 'Fit smaller before saving',
          body: 'Blank fields keep the developed size, while typed Width (px) and Height (px) values fit the picture inside smaller bounds.',
        },
      ],
      faqsHeading: 'DNG to TIFF questions',
      faqs: [
        {
          question: 'Why do colors differ from my camera preview?',
          answer: 'The file bundles raw sensor data with a camera-tuned preview. Conversion develops the Bayer grid directly into 8-bit sRGB with camera white balance, skipping the in-camera contrast curve, so results can look flatter or brighter.',
        },
        {
          question: 'What size does a blank form use?',
          answer: 'Blank fields keep the full developed picture. Typed Width (px) or Height (px) values shrink it proportionally before the TIFF is written.',
        },
        {
          question: 'Which DNG files are supported?',
          answer: 'Only supported Bayer-mosaic DNG files develop into a still image. Other files renamed with a DNG extension are refused with a notice and no download.',
        },
        {
          question: 'What does the exported TIFF contain?',
          answer: 'It arrives as one still page with lossless compression and no sensor mosaic data. Metadata such as location and camera details is removed, so the file is ready for layouts and archives.',
        },
      ],
      relatedSlugs: ['dng-to-jpg', 'dng-to-png', 'photo-editor'],
    },
  },
};

export default editorial;
