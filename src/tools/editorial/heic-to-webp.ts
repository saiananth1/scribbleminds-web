import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Convert HEIC to WebP for Smaller Web Images',
      description:
        'Turn iPhone HEIC photos into lightweight WebP images for faster pages. Keep full size or set width, height, and quality; still photos only.',
      heading: 'Convert HEIC to WebP',
    },
    marketing: {
      subtitle:
        'Convert iPhone HEIC photos to lightweight WebP images for faster pages, keeping full size or a smaller size you choose.',
      howToHeading: 'Convert an iPhone HEIC photo for the web',
      howToSteps: [
        'Choose a still HEIC photo, or drag it into the area above.',
        'Leave Width (px), Height (px), and WebP quality blank for full-size lossless output, or type values to shrink the export.',
        'Select Convert HEIC to WebP, then download the finished WebP image.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Lossless WebP by default',
          body: 'Blank WebP quality exports lossless WebP, keeping photo pixels exact while trimming the download for pages.',
        },
        {
          icon: 'layers',
          title: 'Only the still photo travels',
          body: 'The primary still frame exports while depth maps, gain maps, motion, and sequences stay behind in the original.',
        },
        {
          icon: 'shield',
          title: 'Location details removed',
          body: 'Embedded location and camera metadata is stripped during export, so the WebP shares cleanly.',
        },
      ],
      faqsHeading: 'HEIC to WebP questions',
      faqs: [
        {
          question: 'Will my Live Photo motion or portrait depth carry into the WebP?',
          answer:
            'No. Only the primary still photo exports. Depth maps, gain maps, motion, and burst sequences are discarded. Keep the original HEIC if you need those extras.',
        },
        {
          question: 'Will the WebP have a transparent background?',
          answer:
            'No. HEIC photos carry no transparency, so the WebP exports with an opaque frame. WebP supports transparency, but this conversion cannot invent it from a photo.',
        },
        {
          question: 'What are the file size and dimension limits?',
          answer:
            'Each conversion handles one still photo up to 16 MB, with at most 4,096 pixels per side and 12.5 megapixels. With blank size fields the WebP keeps the source display size. If a file exceeds these ceilings, export a smaller copy from your photo app first.',
        },
        {
          question: 'Why is the WebP larger than my HEIC, and what does quality do?',
          answer:
            'HEIC uses very efficient compression, so lossless WebP can outweigh the original at the same display size. Leave WebP quality blank for lossless output, or type a value to trade a little fidelity for a smaller file.',
        },
      ],
      relatedSlugs: ['heic-to-jpg', 'heic-to-png', 'heic-to-avif'],
    },
  },
};

export default editorial;
