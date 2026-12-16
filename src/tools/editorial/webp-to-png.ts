import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'WebP to PNG Converter — Keep Alpha Transparency',
      description: 'Decode still or animated WebP files into lossless 8-bit sRGB PNG with full alpha transparency kept. Resize proportionally and strip embedded metadata.',
    },
    marketing: {
      subtitle: 'Turn a WebP graphic into a universally supported PNG while keeping transparent and semi-transparent edges intact.',
      howToHeading: 'Convert a WebP image to PNG',
      howToSteps: [
        'Click Choose WebP to load a still or animated .webp file up to 16 MB.',
        'Leave Width (px) and Height (px) blank for the original size, or enter bounds to resize proportionally.',
        'Select Convert WebP to PNG and click Download image when the preview appears.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Preserves 8-bit alpha transparency',
          body: 'Keeps cutouts, drop shadows, and semi-transparent pixels intact from both lossless and lossy WebP files.',
        },
        {
          icon: 'eye',
          title: 'Coalesces multi-frame WebP cleanly',
          body: 'Rebuilds animated WebP frames before exporting the first displayed picture at full clarity when a still PNG is needed.',
        },
        {
          icon: 'sliders',
          title: 'Optional proportional pixel bounds',
          body: 'Fits Width (px) or Height (px) inside your target dimensions using Lanczos scaling without stretching the artwork.',
        },
      ],
      faqsHeading: 'WebP to PNG questions',
      faqs: [
        {
          question: 'What happens when I upload an animated WebP?',
          answer: 'Because PNG outputs here are single still images, the converter coalesces the frames and exports only the first displayed frame. Use WebP to GIF if you need to keep motion.',
        },
        {
          question: 'Does converting a lossy WebP to PNG improve image sharpness?',
          answer: 'No. PNG stores the decoded WebP pixels losslessly from that point onward, preserving transparency and preventing new blur on future edits, without restoring lost detail.',
        },
        {
          question: 'Why is the exported PNG larger than my original WebP?',
          answer: 'WebP often compresses photographic scenes and web graphics more aggressively than lossless PNG. Consider compressing or using JPG when transparency is unnecessary.',
        },
      ],
      relatedSlugs: ['webp-to-jpg', 'webp-to-gif', 'png-to-webp'],
    },
  },
};

export default editorial;
