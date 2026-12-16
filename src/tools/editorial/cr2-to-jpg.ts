import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CR2 to JPG — Develop Canon RAW for Sharing',
      description:
        'Develop a Canon CR2 RAW file into a shareable 8-bit sRGB JPG on your device. Keep the full developed size or type smaller dimensions first.',
    },
    marketing: {
      subtitle:
        'Develop a compatible Canon CR2 camera file into an 8-bit sRGB JPG image for sharing or upload forms.',
      howToHeading: 'Develop a CR2 into a JPG',
      howToSteps: [
        'Choose one Canon CR2 file up to 16 MB.',
        'Leave Width (px), Height (px), and JPG quality blank for the developed size at 92, or type smaller values.',
        'Select Convert CR2 to JPG, then compare tones with the camera preview before sharing.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Developed, not preview-copied',
          body: 'Sensor data develops into 8-bit sRGB with camera white balance, so tones can look flatter than the camera screen.',
        },
        {
          icon: 'sliders',
          title: 'Size and quality stay photographic',
          body: 'Blank fields keep the developed size at the default quality. Typed limits shrink the export for strict upload forms.',
        },
        {
          icon: 'zap',
          title: 'RAW stays yours',
          body: 'Only a JPG is exported. The CR2 keeps its sensor data untouched for a later develop in dedicated software.',
        },
      ],
      faqsHeading: 'CR2 to JPG questions',
      faqs: [
        {
          question: 'Why do tones differ from my camera screen?',
          answer:
            'The file stores raw sensor data beside a camera-tuned preview. Conversion develops the sensor grid directly with camera white balance, skipping the in-camera contrast curve, so results can look flatter or brighter.',
        },
        {
          question: 'What does leaving the size and quality fields blank do?',
          answer:
            'Blank fields keep the developed dimensions at the default quality. Type a width or height to fit an upload form, or lower quality to trim bytes.',
        },
        {
          question: 'Which CR2 files are supported?',
          answer:
            'Supported full-size Bayer-mosaic Canon CR2 files develop as still images. Renamed documents or truncated downloads are refused with a clear unreadable-file message.',
        },
        {
          question: 'Why convert to JPG instead of PNG?',
          answer:
            'JPG uses quality-controlled lossy compression that keeps photographic detail small enough for sharing and strict portals. Pick CR2 to PNG when you want lossless pixels for further editing.',
        },
      ],
      relatedSlugs: ['cr2-to-png', 'dng-to-jpg', 'compress-image'],
    },
  },
};

export default editorial;
