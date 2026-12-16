import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PNG to WebP — Smaller Files, Same Look',
      description: 'Turn PNG screenshots and logos into WebP files that keep transparency. Resize with the size fields or leave quality blank for lossless output.',
    },
    marketing: {
      subtitle: 'Convert PNG graphics and screenshots to WebP. Keep transparency and full size, or set a new size before saving.',
      howToHeading: 'Turn a PNG into a WebP',
      howToSteps: [
        'Choose a still PNG from your device.',
        'Leave Width (px) and Height (px) blank for full size, and leave WebP quality blank for lossless output.',
        'Select Convert PNG to WebP, then download the WebP file and check transparency.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Transparency stays intact',
          body: 'See-through backgrounds and soft edges carry into WebP unchanged, since the format keeps a full alpha channel.',
        },
        {
          icon: 'compress',
          title: 'Lossless output by default',
          body: 'Leave the quality field blank and every pixel survives exactly, usually packed tighter than the source PNG.',
        },
        {
          icon: 'sliders',
          title: 'Resize in the same pass',
          body: 'Enter a width or height to downscale a graphic before saving, instead of resizing the download afterward.',
        },
      ],
      faqsHeading: 'PNG to WebP questions',
      faqs: [
        {
          question: 'Will my transparent background survive the conversion?',
          answer: 'Yes. WebP keeps full alpha transparency, so see-through areas and soft edges land in the download unchanged.',
        },
        {
          question: 'Are animated PNG files supported?',
          answer: 'No. Only still PNG images are accepted. Convert multi-frame animation from a GIF source instead.',
        },
        {
          question: 'Does the WebP use lossless compression, and where does it open?',
          answer: 'Yes. Leaving quality blank encodes every pixel exactly with no compression damage. All modern browsers open WebP, though some older desktop programs still ask for PNG.',
        },
        {
          question: 'What are the file size and dimension limits?',
          answer: 'Files up to 16 MB convert, with at most 4,096 pixels on either side and 12.5 megapixels.',
        },
      ],
      relatedSlugs: ['webp-to-png', 'png-to-jpg', 'compress-image'],
    },
  },
};

export default editorial;
