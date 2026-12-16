import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'JPG to PNG Converter — Lossless & Upright EXIF',
      description: 'Turn a JPG photo into a lossless 8-bit sRGB PNG on your device. Applies EXIF orientation, strips camera tags, and fits optional pixel bounds.',
    },
    marketing: {
      subtitle: 'Save a decoded JPG as an opaque, lossless PNG to prevent extra compression damage during editing.',
      howToHeading: 'Export a JPG as a lossless PNG',
      howToSteps: [
        'Click Choose JPG to pick one JPEG file (.jpg, .jpeg, .jfif, or .jpe) up to 16 MB.',
        'Leave Width (px) and Height (px) blank for full display size, or set bounds to shrink proportionally.',
        'Select Convert JPG to PNG, verify the preview and file size, then click Download image.',
      ],
      features: [
        {
          icon: 'rotate',
          title: 'Applies EXIF orientation automatically',
          body: 'Bakes camera rotation tags into the output pixels before stripping metadata, so portrait shots open upright everywhere.',
        },
        {
          icon: 'sliders',
          title: 'Lossless re-saves with optional bounds',
          body: 'Stores decoded 8-bit sRGB pixels without further JPEG degradation and fits Width (px) or Height (px) using Lanczos scaling.',
        },
        {
          icon: 'shield',
          title: 'Removes camera and location tags',
          body: 'Converts embedded color profiles to sRGB and strips EXIF GPS data and camera tags from the exported PNG.',
        },
      ],
      faqsHeading: 'JPG to PNG questions',
      faqs: [
        {
          question: 'Why does a photo usually get larger when converted to PNG?',
          answer: 'PNG stores every decoded pixel losslessly instead of discarding grain and subtle color shifts. Detailed camera photos commonly triple in byte size, while flat graphics with solid color blocks often shrink.',
        },
        {
          question: 'Does converting a JPG to PNG make its background transparent?',
          answer: 'No. JPEG files carry no alpha channel, so the exported PNG stays fully opaque. Use Remove Image Background after converting if you need a transparent cutout.',
        },
        {
          question: 'Can PNG conversion sharpen blocky JPEG compression artifacts?',
          answer: 'No. Converting decodes the existing JPEG pixels once and locks them in so future saves do not degrade the image further, but lost detail cannot be recreated.',
        },
      ],
      relatedSlugs: ['png-to-jpg', 'remove-image-background', 'jpg-to-webp'],
    },
  },
};

export default editorial;
