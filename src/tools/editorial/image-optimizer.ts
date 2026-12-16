import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Image Optimizer — Convert Images to WebP',
      description: 'Encode a PNG, JPG, GIF, SVG, AVIF, or HEIC image to WebP at 1%–100% quality while keeping transparency, and compare original vs. compressed bytes.',
    },
    marketing: {
      subtitle: 'Convert one image into a same-size WebP file at 72% default quality and check the byte savings.',
      howToHeading: 'Optimize an image to WebP',
      howToSteps: [
        'Choose one image file under Choose file(s).',
        'Set Quality between 1 and 100 (starts at 72).',
        'Select Image Optimizer, inspect the Saved column, and download the .webp file.',
      ],
      features: [
        {
          icon: 'compress',
          title: '72% WebP compression default',
          body: 'Converts directly to WebP at original pixel dimensions and prints Original, Compressed, and Saved byte totals.',
        },
        {
          icon: 'layers',
          title: 'Full and soft alpha retention',
          body: 'Preserves transparent strips and semi-transparent pixels cleanly inside the exported WebP image.',
        },
        {
          icon: 'sliders',
          title: 'Auto-clamped Quality input',
          body: 'Rounds decimals and clamps out-of-range inputs between 1% and 100% without rejecting your run.',
        },
      ],
      faqsHeading: 'Image Optimizer questions',
      faqs: [
        {
          question: 'Why can the Saved column show a positive percentage like +12%?',
          answer: 'A positive delta means the encoded output is larger than the input—common on tiny images, already-compressed JPEGs at high quality, or WebKit browsers that fall back to PNG bytes under a .webp extension.',
        },
        {
          question: 'Does Image Optimizer keep semi-transparent pixels or process multiple files?',
          answer: 'Alpha transparency including partial opacity carries over into WebP. This tool accepts one image at a time; use Batch Compress with Format set to webp for up to 20 files.',
        },
        {
          question: 'What happens if I type 0, 101, or 72.6 into Quality?',
          answer: 'The optimizer rounds decimals to whole numbers and clamps between 1 and 100, so 72.6 runs at 73% quality, 0 runs at 1%, and 101 runs at 100%.',
        },
      ],
      relatedSlugs: ['batch-compress', 'compress-image', 'image-viewer'],
    },
  },
};

export default editorial;
