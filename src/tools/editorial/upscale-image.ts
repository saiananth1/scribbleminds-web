import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Upscale Image 2×, 3× or 4× — Lanczos PNG',
      description: 'Enlarge icons, graphics, and small photos by 2×, 3×, or 4× with Lanczos interpolation into a transparent PNG up to 4,096 pixels per side.',
    },
    marketing: {
      subtitle: 'Scale small graphics or photos to 2×, 3×, or 4× dimensions using Lanczos filtering and export a transparent PNG.',
      howToHeading: 'Enlarge an image by 2×, 3×, or 4×',
      howToSteps: [
        'Choose one image up to 16 MiB whose enlarged dimensions fit within 4,096 pixels per side.',
        'Pick 2×, 3×, or 4× under Enlargement.',
        'Select Upscale image, inspect edge sharpness, and download the PNG.',
      ],
      features: [
        {
          icon: 'spark',
          title: 'Lanczos 2× to 4× scaling',
          body: 'Multiplies width and height cleanly with Lanczos filtering to smooth curves better than basic pixel doubling.',
        },
        {
          icon: 'info',
          title: 'Automatic 12.5 MP output check',
          body: 'Verifies the enlarged canvas stays within 4,096 pixels per side and 12.5 megapixels before encoding.',
        },
        {
          icon: 'layers',
          title: 'Lossless transparent PNG output',
          body: 'Keeps alpha channels on icons and cutouts, exports 8-bit sRGB pixels, and strips EXIF camera metadata.',
        },
      ],
      faqsHeading: 'Upscale Image questions',
      faqs: [
        {
          question: 'What is the largest source image I can upscale by 2×, 3×, or 4×?',
          answer: 'Because output cannot exceed 4,096 pixels per side or 12.5 megapixels, inputs can be up to 2,048 px (~3.1 MP) for 2×, 1,365 px (~1.38 MP) for 3×, or 1,024 px (~0.78 MP) for 4×.',
        },
        {
          question: 'Does Lanczos upscaling sharpen blurry photos or add AI detail?',
          answer: 'No. Lanczos calculates intermediate pixels mathematically from existing neighbors without generative invention, so clean icons scale smoothly while blurry or compressed photos stay soft.',
        },
        {
          question: 'Why is the upscaled PNG much larger in kilobytes?',
          answer: 'Scaling 4× creates 16 times as many pixels, and lossless PNG stores every pixel without compression artifacts. Use Compress image or Sharpen Image afterward if needed.',
        },
      ],
      relatedSlugs: ['resize-image', 'sharpen-image', 'compress-image'],
    },
  },
};

export default editorial;
