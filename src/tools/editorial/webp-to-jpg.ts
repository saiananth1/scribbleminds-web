import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'WebP to JPG — White Backdrop & Quality Control',
      description: 'Export WebP pictures and first-frame animations as JPG on your device. Blend transparency onto solid white, pick quality 1–100, and fit custom dimensions.',
    },
    marketing: {
      subtitle: 'Turn WebP graphics or web photos into widely accepted JPGs with adjustable quality and white background fill.',
      howToHeading: 'Convert a WebP file to JPG',
      howToSteps: [
        'Click Choose WebP to upload a still or animated .webp file up to 16 MB.',
        'Leave Width (px), Height (px), and JPG quality blank for original size at 92, or type custom limits.',
        'Select Convert WebP to JPG, check the preview, then click Download image.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Blends alpha transparency onto white',
          body: 'Composites semi-transparent shadows and cutouts against solid white before JPEG encoding, avoiding dark background fringes.',
        },
        {
          icon: 'sliders',
          title: 'Quality 92 default or 1–100 control',
          body: 'Adjusts JPG quality from 1 to 100 and scales proportionally inside optional Width (px) and Height (px) bounds.',
        },
        {
          icon: 'check',
          title: 'Extracts frame 1 from animations',
          body: 'Coalesces multi-frame WebP sequences up to 48 frames and saves the opening frame as a clean still JPG.',
        },
      ],
      faqsHeading: 'WebP to JPG questions',
      faqs: [
        {
          question: 'What happens to transparent areas when converting WebP to JPG?',
          answer: 'JPEG does not support transparency. Fully transparent regions become solid white, and semi-transparent edges blend cleanly against white. Convert to WebP to PNG if you need transparency preserved.',
        },
        {
          question: 'How small should I set JPG quality to save space?',
          answer: 'Blank defaults to quality 92 for sharp photos. Dropping to quality 75 noticeably shrinks file size while keeping smooth gradients clear, though fine text edges can soften.',
        },
        {
          question: 'Can I convert an animated WebP into a moving image?',
          answer: 'No, JPG supports only a single frame, so animations export frame 1. Use WebP to GIF to preserve frame delays and loop behavior.',
        },
      ],
      relatedSlugs: ['webp-to-png', 'compress-image', 'webp-to-gif'],
    },
  },
};

export default editorial;
