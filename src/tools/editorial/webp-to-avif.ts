import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'WebP to AVIF — Smaller Images, Same Look',
      description: 'Convert WebP pictures to AVIF for smaller files with transparency kept. Keep original size or resize first, with an optional quality setting.',
    },
    marketing: {
      subtitle: 'Turn WebP pictures into compact AVIF files that keep transparency and sharp detail, ready for faster pages and modern galleries.',
      howToHeading: 'Convert a WebP picture to AVIF',
      howToSteps: [
        'Choose one WebP picture up to 16 MB.',
        'Leave Width (px) and Height (px) blank to keep the original size, or type one to fit proportionally smaller. Leave AVIF quality blank for the default output.',
        'Select Convert WebP to AVIF, then download the AVIF and check transparency and detail.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Smaller files for the same picture',
          body: 'AVIF compresses the same picture into fewer bytes than WebP, so galleries and product pages load faster on slow connections.',
        },
        {
          icon: 'layers',
          title: 'Transparency stays intact',
          body: 'See-through backgrounds and soft cutout edges carry over into AVIF, ready for overlays and page designs.',
        },
        {
          icon: 'sliders',
          title: 'Quality left blank stays balanced',
          body: 'Blank AVIF quality uses the default balance of size and detail. Type a value only when a smaller file matters more.',
        },
      ],
      faqsHeading: 'WebP to AVIF questions',
      faqs: [
        {
          question: 'What happens to an animated WebP?',
          answer: 'Only the first displayed frame is saved as a still AVIF. Frame timing and looping are discarded, so convert to GIF instead when the motion must keep playing.',
        },
        {
          question: 'Will transparency survive the conversion?',
          answer: 'Yes. AVIF keeps full alpha, so see-through backgrounds and soft cutout edges from the WebP stay transparent in the download.',
        },
        {
          question: 'What does a blank AVIF quality field do?',
          answer: 'It keeps the default balance of size and detail. Type a value only when a smaller file matters more than exact sharpness.',
        },
        {
          question: 'Does the AVIF keep embedded details?',
          answer: 'No. Embedded information is removed during export. Colors map into standard sRGB so the picture looks consistent across viewers.',
        },
      ],
      relatedSlugs: ['webp-to-png', 'webp-to-jpg', 'webp-to-gif'],
    },
  },
};

export default editorial;
