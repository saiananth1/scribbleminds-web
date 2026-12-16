import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'WebP to PNG — Keep Transparency Lossless',
      description: 'Convert a still WebP or the first frame of an animation to PNG. Alpha transparency is preserved with lossless compression at the same dimensions.',
    },
    marketing: {
      subtitle: 'Save a still WebP or the first frame of an animation as a PNG image. Keep the original size or resize it before downloading.',
      howToHeading: 'Convert a WebP to a PNG still',
      howToSteps: [
        'Choose one WebP up to 16 MB and 4,096 px per side; animations convert from the first frame.',
        'Leave Width (px) and Height (px) blank for full size, or set one to fit proportionally smaller.',
        'Select Convert WebP to PNG, then download the image and check transparency.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Full alpha survives the trip',
          body: 'Half-transparent and fully transparent WebP pixels decode exactly, including soft edges, and land in the PNG unchanged.',
        },
        {
          icon: 'scissors',
          title: 'Animation becomes a still frame',
          body: 'Only the first displayed frame of an animated WebP is saved. Convert to GIF instead when motion must survive.',
        },
        {
          icon: 'shield',
          title: 'Clean 8-bit sRGB pixels',
          body: 'ICC profiles map into standard sRGB and embedded metadata is stripped, so colors stay consistent across viewers.',
        },
      ],
      faqsHeading: 'WebP to PNG questions',
      faqs: [
        {
          question: 'What happens to an animated WebP?',
          answer: 'Only the first displayed frame is saved as a still PNG. Frame timing and looping are discarded. Convert to GIF instead when the animation must keep playing.',
        },
        {
          question: 'Does transparency survive the conversion?',
          answer: 'Yes. Opaque, half-transparent, and fully transparent pixels decode exactly and land in the PNG unchanged, so soft edges and cutouts stay intact.',
        },
        {
          question: 'Why is the PNG bigger than my WebP?',
          answer: 'WebP compresses aggressively while PNG stores every pixel losslessly. A 64 × 32 picture that fits in 80 bytes as WebP can need 133 bytes as PNG. Use Compress image afterward for a smaller lossy file.',
        },
        {
          question: 'What are the size limits?',
          answer: 'Files up to 16 MB convert with at most 4,096 pixels per side and 12.5 megapixels. Animated files support up to 48 frames and 12 million pixels across full-size frames.',
        },
      ],
      relatedSlugs: ['webp-to-jpg', 'png-to-webp', 'compress-image'],
    },
  },
};

export default editorial;
