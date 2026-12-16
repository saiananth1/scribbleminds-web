import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Compress Image to Byte Limit — JPG & WebP',
      description: 'Fit an image under an exact byte limit in JPG or WebP. Search quality from 5 to 94, optionally downscale by 70%, and check output size before downloading.',
      heading: 'Compress image',
    },
    marketing: {
      subtitle: 'Set a byte ceiling for JPG or WebP output and choose whether the compressor may shrink pixel dimensions to fit.',
      howToHeading: 'Fit an image under a byte ceiling',
      howToSteps: [
        'Choose one image up to 16 MiB, 4,096 pixels per side, and 12.5 megapixels.',
        'Pick a size shortcut or enter Maximum bytes, choose JPG or WebP under Output format, and toggle Allow smaller dimensions if needed.',
        'Select Compress image, then verify the output bytes and pixel dimensions before downloading.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Quality search from 5 to 94',
          body: 'Binary-searches JPG or WebP quality up to 94 to keep the highest clarity that fits under your Maximum bytes limit.',
        },
        {
          icon: 'compress',
          title: 'Optional 70% dimension passes',
          body: 'Leave Allow smaller dimensions off to lock pixel size, or enable it for 70% Lanczos shrink steps until the file fits.',
        },
        {
          icon: 'shield',
          title: 'Metadata stripped on export',
          body: 'Exports 8-bit sRGB pixels with EXIF camera and GPS metadata removed while keeping displayed orientation upright.',
        },
      ],
      faqsHeading: 'Compress Image questions',
      faqs: [
        {
          question: 'Will the downloaded file match Maximum bytes exactly?',
          answer: 'No. Maximum bytes is a ceiling, so the output is equal to or smaller than your target. If even quality 5 exceeds the ceiling, compression stops with an error instead of returning an oversized file.',
        },
        {
          question: 'How do I convert KB or MB portal limits into bytes?',
          answer: 'Use the 50 KB to 1 MB shortcuts or multiply KB by 1,000 and MB by 1,000,000 in Maximum bytes, up to 16,777,216 bytes. Check the byte count shown beside the download link before uploading.',
        },
        {
          question: 'Why are animations or camera metadata missing from the output?',
          answer: 'Animated GIF or WebP files and multipage TIFFs compress only their first frame or page. Exports write 8-bit sRGB pixels and strip embedded EXIF camera and location tags.',
        },
      ],
      relatedSlugs: ['resize-image', 'crop-image', 'bulk-resize-images'],
    },
  },
};

export default editorial;
