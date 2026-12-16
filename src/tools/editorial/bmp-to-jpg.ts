import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'BMP to JPG Converter — Smaller Files, Same Photo',
      description: 'Turn a bulky BMP bitmap into a compact JPG in your browser. Keep full size or resize first, tune JPEG quality, and flatten transparency onto white.',
    },
    marketing: {
      subtitle: 'Shrink an uncompressed BMP bitmap into a shareable JPG for uploads, email, or the web, with optional resizing and quality control.',
      howToHeading: 'Make a JPG from your BMP',
      howToSteps: [
        'Choose a BMP bitmap file to convert.',
        'Leave Width (px) and Height (px) blank to keep full size, or enter bounds to fit inside. Set JPG quality or keep the default.',
        'Select Convert BMP to JPG, then download the JPG.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Transparency flattens onto white',
          body: 'JPEG has no transparency channel, so see-through regions become white during export. Keep the BMP if the background must stay clear.',
        },
        {
          icon: 'sliders',
          title: 'Resize and quality in one pass',
          body: 'Leave Width (px) and Height (px) blank for full size. JPG quality tunes the balance between file size and photo detail.',
        },
        {
          icon: 'shield',
          title: 'Metadata stripped on export',
          body: 'Export writes a brand-new JPG from the decoded pixels. Embedded location and camera details do not carry over.',
        },
      ],
      faqsHeading: 'BMP to JPG questions',
      faqs: [
        {
          question: 'What happens to transparent areas in my BMP?',
          answer: 'JPG has no transparency channel, so see-through regions are composited over white during export. Convert to PNG instead if the background must stay clear.',
        },
        {
          question: 'Does converting BMP to JPG lose quality?',
          answer: 'JPG uses lossy compression that shrinks bulky bitmaps for sharing and strict upload portals. Keep the original BMP if you need an untouched copy later.',
        },
        {
          question: 'Why are BMP files so large?',
          answer: 'BMP stores pixels with little or no compression, so files run far larger than modern formats. Converting re-encodes the same pixels, and the quality setting controls how much detail the JPG keeps.',
        },
        {
          question: 'What is the largest file I can convert?',
          answer: 'Files up to 16 MB are accepted. With the size fields blank, the JPG keeps the source display size.',
        },
      ],
      relatedSlugs: ['bmp-to-png', 'bmp-to-webp', 'compress-image'],
    },
  },
};

export default editorial;
