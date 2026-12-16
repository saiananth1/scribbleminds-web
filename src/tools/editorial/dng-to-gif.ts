import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'DNG to GIF — Share RAW Photos as GIFs',
      description: 'Develop a supported Bayer-mosaic DNG camera file into a compact GIF for stickers and flat graphics. Keep full size or fit smaller first.',
    },
    marketing: {
      subtitle: 'Develop a compatible DNG camera file into a compact GIF for stickers, badges, and simple graphics that play anywhere.',
      howToHeading: 'Develop a DNG into a GIF',
      howToSteps: [
        'Choose one supported Bayer-mosaic DNG file up to 16 MB.',
        'Leave Width (px) and Height (px) blank to keep the developed size, or type smaller values to fit it down.',
        'Select Convert DNG to GIF, then check flat areas and edges before downloading the GIF.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Developed from sensor data',
          body: 'The Bayer grid demosaics into 8-bit sRGB with camera white balance, so tones can look flatter than the camera preview.',
        },
        {
          icon: 'convert',
          title: 'Small palette, crisp flat art',
          body: 'GIF keeps a small color set, so logos and badges stay crisp while smooth skies and skin can show bands.',
        },
        {
          icon: 'sliders',
          title: 'Size stays under your control',
          body: 'Blank fields keep the developed dimensions; typed Width (px) fits proportionally for forums and chats.',
        },
      ],
      faqsHeading: 'DNG to GIF questions',
      faqs: [
        {
          question: 'Why do colors differ from my camera preview?',
          answer: 'The file bundles raw sensor data with a camera-tuned preview. Conversion demosaics the Bayer grid directly into 8-bit sRGB with camera white balance, skipping the in-camera contrast curve, so results can look flatter or brighter.',
        },
        {
          question: 'Will smooth photos look the same as GIF?',
          answer: 'GIF works with a small color set, so gentle skies and skin tones can show visible bands. Flat logos and badges convert cleanly. For photos with soft shading, convert to JPG or PNG instead.',
        },
        {
          question: 'Which DNG files are supported?',
          answer: 'Supported Bayer-mosaic DNG files develop as still 8-bit images. Files that are not genuine DNG sensor data are refused with a clear unreadable-file message.',
        },
      ],
      relatedSlugs: ['dng-to-jpg', 'dng-to-png', 'photo-editor'],
    },
  },
};

export default editorial;
