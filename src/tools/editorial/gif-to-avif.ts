import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Convert GIF to AVIF — Smaller Still Images',
      description: 'Save a GIF as a compact still AVIF for faster pages. Keep full size or fit smaller dimensions, tune quality, and keep transparency intact.',
    },
    marketing: {
      subtitle: 'Save a still GIF or the first frame of a loop as a compact AVIF image for faster pages, keeping transparency intact.',
      howToHeading: 'Convert a GIF to AVIF',
      howToSteps: [
        'Choose one GIF.',
        'Leave Width (px), Height (px), and AVIF quality blank for the original look, or type smaller values.',
        'Select Convert GIF to AVIF, then download the AVIF image.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Loop becomes a still',
          body: 'Animated GIFs export only the first displayed frame as a single AVIF picture, so motion does not carry into the download.',
        },
        {
          icon: 'compress',
          title: 'Compact delivery with transparency',
          body: 'AVIF re-encodes the frame with lossy compression while keeping see-through areas intact for lighter web use.',
        },
        {
          icon: 'sliders',
          title: 'Size and quality in one pass',
          body: 'Blank Width (px) and Height (px) keep the display size, and blank AVIF quality uses the default before you tune it.',
        },
      ],
      faqsHeading: 'GIF to AVIF questions',
      faqs: [
        {
          question: 'Does an animated GIF stay animated in AVIF?',
          answer: 'No. The tool writes a single still AVIF using the first displayed frame, so later motion does not carry over. If you need to keep looping and timing, convert the same GIF to WebP instead.',
        },
        {
          question: 'Will transparency stay intact in the AVIF?',
          answer: 'Yes. AVIF keeps full transparency, so see-through backgrounds in the GIF remain see-through in the download. JPG would flatten those areas onto white instead.',
        },
        {
          question: 'What do blank Width, Height, and quality do?',
          answer: 'Blank Width (px) and Height (px) keep the display size of the GIF frame. Blank AVIF quality uses the default of 85, and typed values trade file size against detail.',
        },
        {
          question: 'What are the file, size, and frame limits?',
          answer: 'Each conversion accepts one GIF up to 16 MB, with up to 4,096 pixels on either side and 12.5 megapixels overall. Animated files support up to 48 frames and 12 million pixels across full-size frames.',
        },
      ],
      relatedSlugs: ['gif-to-webp', 'gif-to-png', 'gif-to-jpg'],
    },
  },
};

export default editorial;
